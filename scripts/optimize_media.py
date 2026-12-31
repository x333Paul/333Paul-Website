#!/usr/bin/env python3
"""Crée les versions web des médias de Assets/ dans web/.

Lancé à deux endroits :
- par Cloudflare à chaque mise en ligne (scripts/build.sh) : le site ne sort jamais avec un média non allégé ;
- par GitHub à chaque ajout dans Assets/, qui enregistre le résultat dans le dépôt.

- Images (jpg, jpeg, png, webp) -> web/<nom>-800.webp, -1200.webp et -1600.webp
  (le navigateur prend la plus petite qui suffit : 1200 couvre les téléphones et la vue projet desktop)
- GIF animés                   -> les mêmes tailles en WebP animé
- Vidéos (mp4, mov, webm)      -> web/<nom>-1080.mp4 (H.264, sans son, lecture immédiate)
                                 + web/<nom>-poster.webp (1re image, affichée si la lecture auto est bloquée)
Les originaux ne sont jamais modifiés. web/sources.json garde l'empreinte de chaque original :
un média n'est recréé que s'il est nouveau ou si son original a changé.
web/placeholders.json : une miniature floutée de chaque média (quelques centaines d'octets), affichée
à la place du gris pendant le chargement.
"""
import base64, hashlib, io, json, pathlib, shutil, subprocess, sys
try:
    from PIL import Image, ImageFilter, ImageOps, ImageSequence
except ImportError:      # inutile pour --check
    Image = None

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "Assets", ROOT / "web"
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
VIDEO_EXT = {".mp4", ".mov", ".webm"}
SKIP = {"FAVICON.png", "Preview.jpeg", "WEBSITE-GIF.mp4"}   # fichiers du site, pas des projets
WIDTHS = (800, 1200, 1600)

MANIFEST = OUT / "sources.json"
PLACEHOLDERS = OUT / "placeholders.json"

def tiny(im):
    """miniature 24 px de large, floutée, en data URI"""
    t = ImageOps.exif_transpose(im).convert("RGB")
    t = t.resize((24, max(1, round(t.height * 24 / t.width))), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1))
    b = io.BytesIO(); t.save(b, "WEBP", quality=40)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()

def digest(path):
    return hashlib.sha1(path.read_bytes()).hexdigest()

def ffmpeg():
    """ffmpeg de la machine, sinon celui du paquet Python (chez Cloudflare, il n'est pas installé)"""
    exe = shutil.which("ffmpeg")
    if not exe:
        import imageio_ffmpeg
        exe = imageio_ffmpeg.get_ffmpeg_exe()
    return exe

def do_animation(src, im):
    frames, times = [], []
    for f in ImageSequence.Iterator(im):
        times.append(f.info.get("duration") or 100)
        frames.append(f.convert("RGBA"))
    for w in WIDTHS:
        out, real = frames, min(w, 1200)     # au-delà de 1200, un WebP animé pèse plus que le GIF d'origine
        if im.width > real:
            size = (real, round(im.height * real / im.width))
            out = [f.resize(size, Image.LANCZOS) for f in frames]
        out[0].save(OUT / f"{src.stem}-{w}.webp", "WEBP", save_all=True, append_images=out[1:],
                    duration=times, loop=0, quality=60, method=4)
    return len(WIDTHS)

def do_image(src):
    made = 0
    with Image.open(src) as im:
        if getattr(im, "is_animated", False):
            return do_animation(src, im)
        im = ImageOps.exif_transpose(im).convert("RGB")
        for w in WIDTHS:
            dst = OUT / f"{src.stem}-{w}.webp"
            out = im.copy()
            if out.width > w:
                out = out.resize((w, round(out.height * w / out.width)), Image.LANCZOS)
            out.save(dst, "WEBP", quality=82, method=6)
            made += 1
    return made

def do_video(src):
    dst = OUT / f"{src.stem}-1080.mp4"
    subprocess.run([ffmpeg(), "-y", "-loglevel", "error", "-i", str(src),
                    "-vf", "scale='min(1080,iw)':-2", "-c:v", "libx264", "-crf", "28",
                    "-preset", "slow", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", str(dst)], check=True)
    poster = OUT / f"{src.stem}-poster.webp"
    subprocess.run([ffmpeg(), "-y", "-loglevel", "error", "-i", str(src), "-frames:v", "1",
                    "-vf", "scale='min(800,iw)':-2", "-q:v", "80", str(poster)], check=True)
    return 2

def outputs(src):
    ext = src.suffix.lower()
    if ext in IMAGE_EXT:
        return [OUT / f"{src.stem}-{w}.webp" for w in WIDTHS]
    return [OUT / f"{src.stem}-1080.mp4", OUT / f"{src.stem}-poster.webp"]

def pending():
    """médias sans version web à jour (--check : code 1 s'il en reste, sans rien installer)"""
    seen = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    return [p for p in sorted(SRC.iterdir())
            if p.is_file() and p.name not in SKIP and p.suffix.lower() in IMAGE_EXT | VIDEO_EXT
            and not (seen.get(p.name) == digest(p) and all(o.exists() for o in outputs(p)))]

def main():
    if Image is None:
        sys.exit("Pillow manquant : pip install pillow")
    OUT.mkdir(exist_ok=True)
    seen = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    made = 0
    for src in sorted(SRC.iterdir()):
        ext = src.suffix.lower()
        if not src.is_file() or src.name in SKIP or ext not in IMAGE_EXT | VIDEO_EXT:
            continue
        h = digest(src)
        if seen.get(src.name) == h and all(o.exists() for o in outputs(src)):
            continue
        try:
            made += do_image(src) if ext in IMAGE_EXT else do_video(src)
            seen[src.name] = h
        except Exception as e:  # un fichier abîmé ne bloque pas les autres
            print(f"! {src.name}: {e}", file=sys.stderr)
    # médias retirés de Assets/ : leurs versions web partent aussi
    stems = {p.stem for p in SRC.iterdir() if p.is_file()}
    for f in OUT.iterdir():
        if f.suffix in (".webp", ".mp4"):
            st = f.stem.rsplit("-", 1)[0]
            if st not in stems:
                f.unlink(); print(f"- {f.name}")
    seen = {k: v for k, v in seen.items() if (SRC / k).exists()}
    MANIFEST.write_text(json.dumps(seen, indent=1, sort_keys=True) + "\n")
    # miniatures : refaites pour tout média nouveau ou changé ({nom: {"h": empreinte, "d": data URI}})
    ph = json.loads(PLACEHOLDERS.read_text()) if PLACEHOLDERS.exists() else {}
    keep = {}
    for src in sorted(SRC.iterdir()):
        ext = src.suffix.lower()
        if not src.is_file() or src.name in SKIP or ext not in IMAGE_EXT | VIDEO_EXT:
            continue
        h = seen.get(src.name, "")[:10]
        if ph.get(src.stem, {}).get("h") == h:
            keep[src.stem] = ph[src.stem]; continue
        try:
            base = src if ext in IMAGE_EXT else OUT / f"{src.stem}-poster.webp"
            with Image.open(base) as im:
                keep[src.stem] = {"h": h, "d": tiny(im)}
        except Exception as e:
            print(f"! miniature {src.name}: {e}", file=sys.stderr)
    PLACEHOLDERS.write_text(json.dumps(keep, indent=0, sort_keys=True) + "\n")
    print(f"{made} fichier(s) créé(s) dans web/")

if __name__ == "__main__":
    if "--check" in sys.argv:
        todo = pending()
        print("À alléger : " + (", ".join(p.name for p in todo) or "rien"))
        sys.exit(1 if todo else 0)
    main()

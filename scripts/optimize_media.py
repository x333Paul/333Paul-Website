#!/usr/bin/env python3
"""Crée les versions web des médias de Assets/ dans web/ (lancé par GitHub à chaque ajout d'image).

- Images (jpg, jpeg, png, webp) -> web/<nom>-800.webp et web/<nom>-1600.webp
- Vidéos (mp4, mov, webm)      -> web/<nom>-1080.mp4 (H.264, sans son, lecture immédiate)
                                 + web/<nom>-poster.webp (1re image, affichée si la lecture auto est bloquée)
Les originaux ne sont jamais modifiés. web/sources.json garde l'empreinte de chaque original :
un média n'est recréé que s'il est nouveau ou si son original a changé.
"""
import hashlib, json, pathlib, subprocess, sys
from PIL import Image, ImageOps

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "Assets", ROOT / "web"
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}
VIDEO_EXT = {".mp4", ".mov", ".webm"}
SKIP = {"FAVICON.png", "Preview.jpeg", "WEBSITE-GIF.mp4"}   # fichiers du site, pas des projets
WIDTHS = (800, 1600)

MANIFEST = OUT / "sources.json"

def digest(path):
    return hashlib.sha1(path.read_bytes()).hexdigest()

def do_image(src):
    made = 0
    with Image.open(src) as im:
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
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src),
                    "-vf", "scale='min(1080,iw)':-2", "-c:v", "libx264", "-crf", "28",
                    "-preset", "slow", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", str(dst)], check=True)
    poster = OUT / f"{src.stem}-poster.webp"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-frames:v", "1",
                    "-vf", "scale='min(800,iw)':-2", "-q:v", "80", str(poster)], check=True)
    return 2

def outputs(src):
    ext = src.suffix.lower()
    if ext in IMAGE_EXT:
        return [OUT / f"{src.stem}-{w}.webp" for w in WIDTHS]
    return [OUT / f"{src.stem}-1080.mp4", OUT / f"{src.stem}-poster.webp"]

def main():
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
    MANIFEST.write_text(json.dumps(seen, indent=1, sort_keys=True) + "\n")
    print(f"{made} fichier(s) créé(s) dans web/")

if __name__ == "__main__":
    main()

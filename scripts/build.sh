#!/usr/bin/env bash
# Commande de build de Cloudflare Pages, lancée à chaque mise en ligne (chaque enregistrement dans Pages CMS).
# Allège les médias qui n'ont pas encore de version web. Un échec ici ne bloque jamais la mise en ligne :
# le site affiche alors l'original.
cd "$(dirname "$0")/.." || exit 0

# rien d'installé ni de recalculé quand tout est déjà à jour
if ! python3 scripts/optimize_media.py --check; then
  python3 -m pip install --quiet --disable-pip-version-check pillow imageio-ffmpeg
  # Cloudflare coupe à 20 min : on s'arrête avant, et on jette les fichiers à moitié écrits
  if ! timeout 900 python3 scripts/optimize_media.py; then
    echo "! optimisation interrompue, les originaux prennent le relais"
    git checkout -q -- web && git clean -fdq web
  fi
fi

# Cloudflare refuse toute la mise en ligne si un fichier dépasse 25 Mio : un original trop lourd
# reste dans le dépôt mais n'est pas publié (sa version web suffit)
find Assets -type f -size +25600k -print -delete
exit 0

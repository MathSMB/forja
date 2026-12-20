#!/usr/bin/env bash
# gravar-demo · transforma o vídeo bruto (.webm) em MP4 leve e num GIF curto para o PR.
# Uso: bash demo/editar.sh <pasta>    (lê <pasta>/video.webm, grava demo.mp4 e demo.gif)
# Alvo: MP4 com menos de 10 MB e GIF com menos de 8 MB (limites práticos do GitHub).
# Instalado pela skill gravar-demo do kit Forja.
set -euo pipefail
P="${1:?pasta}"
[ -f "$P/video.webm" ] || { echo "sem vídeo em $P"; exit 0; }
command -v ffmpeg > /dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg > /dev/null; }

for crf in 26 30 34; do
  ffmpeg -loglevel error -y -i "$P/video.webm" -vf "fps=30" -c:v libx264 -pix_fmt yuv420p \
    -crf "$crf" -movflags +faststart -an "$P/demo.mp4"
  [ "$(stat -c %s "$P/demo.mp4")" -lt 10000000 ] && break
done
for w in 720 560 420; do
  ffmpeg -loglevel error -y -t 30 -i "$P/video.webm" \
    -vf "fps=8,scale=$w:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer" \
    "$P/demo.gif"
  [ "$(stat -c %s "$P/demo.gif")" -lt 8000000 ] && break
done
[ "$(stat -c %s "$P/demo.gif")" -lt 8000000 ] || rm -f "$P/demo.gif"
rm -f "$P/video.webm"; rm -rf "$P/bruto"
ls -la "$P"

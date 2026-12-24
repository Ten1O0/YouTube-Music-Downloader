#!/usr/bin/env bash
# Pone en el servidor de casa la comprobación diaria de yt-dlp. Se lanza allí, como root, con esta carpeta ya copiada:
#   instalar.sh ORIGEN
# Guarda antes una copia de lo que hay y conserva su línea IMG=. El temporizador (music-ytdlp-update.timer) no cambia.
set -euo pipefail
ORIGEN=$1
DENTRO=/usr/local/lib/music/ytdlp-update.sh; FUERA=/usr/local/sbin/music-ytdlp-update
bash -n "$ORIGEN/ytdlp-update.sh"; bash -n "$ORIGEN/music-ytdlp-update"
IMG=$(grep -m1 '^IMG=music-app:' "$FUERA")
SELLO=$(date +%Y%m%d%H%M%S)
install -d -m 700 /root/copias-ytdlp
cp -p "$DENTRO" "/root/copias-ytdlp/ytdlp-update.sh.$SELLO"
cp -p "$FUERA" "/root/copias-ytdlp/music-ytdlp-update.$SELLO"
# cat y no install: conserva el dueño y los permisos de cada archivo
cat "$ORIGEN/ytdlp-update.sh" > "$DENTRO"
sed "s/^IMG=music-app:.*/$IMG/" "$ORIGEN/music-ytdlp-update" > "$ORIGEN/.fuera"
cat "$ORIGEN/.fuera" > "$FUERA"
echo "  OK: instalada con $IMG. Copia de la anterior en /root/copias-ytdlp (*.$SELLO)."

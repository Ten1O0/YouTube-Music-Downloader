#!/usr/bin/env bash
# Se ejecuta DENTRO de un contenedor puntual (imagen music-app, usuario 10002, sin root); lo lanza cada día
# music-ytdlp-update, en el servidor de casa. Se instala con instalar.sh.
#
# Actualiza yt-dlp[default] (con su yt-dlp-ejs emparejado) en el volumen /opt/ytdlp, lo prueba con vídeos de verdad
# y solo entonces lo pone en servicio. Conserva siempre la versión anterior.
#   /opt/ytdlp/current   -> lo que usa la app (PYTHONPATH)
#   /opt/ytdlp/previous  -> la versión anterior, para volver atrás
#   /opt/ytdlp/new       -> la candidata, mientras se prueba
#   /opt/ytdlp/bloqueado -> existe mientras YouTube esté bloqueando la conexión
#
# Un solo vídeo no basta: en diciembre de 2026 YouTube bloqueó la conexión de casa para casi todo, pero seguía
# dejando leer el de siempre (Rick Astley), y esta prueba dio dos días por buenos con todas las descargas fallando.
#
# Con SALIDA se prueba por el túnel, que es por donde descarga la app (plan 34). Si el túnel no contesta, se prueba por
# la conexión propia, que es lo que hace también la app.
#
# Códigos de salida: 0 = correcto (sin cambios o actualizado), 1 = yt-dlp falla (sigue lo que había),
# 2 = YouTube bloquea la conexión: no es culpa de la versión, así que no se cambia nada,
# 3 = todo bien, pero el túnel no contesta.
set -uo pipefail
BASE="${BASE:-/opt/ytdlp}"
NEW=$BASE/new; CUR=$BASE/current; PREV=$BASE/previous; MARCA=$BASE/bloqueado
PAUSA="${PAUSA:-20}"      # segundos entre vídeos: pedirlos seguidos alimentaría el propio bloqueo
VIDEOS="${VIDEOS:-6hytsVV2OqI kJQP7kiw5Fk 9bZkp7q19f0 fJ9rUzIMcZQ JGwWNGJdvx8 hT_nvWreIhg YQHsXMglC9A OPf0YbXqDm0 pRpeEdMmmQ0 CevxZvSJLk8 RgKAFK5djSk}"
SALIDA="${SALIDA:-}"; CAIDO=0
log() { echo "[music-ytdlp] $*"; }

version_de() {   # version_de <ruta> <paquete>
  PYTHONPATH="$1" python - "$2" <<'PY' 2>/dev/null
import sys, importlib.metadata as m
print(m.version(sys.argv[1]))
PY
}

# Lee un vídeo con las opciones de la app, sin descargarlo: 0 = da el audio, 2 = YouTube bloquea, 1 = otro fallo.
# «not a bot» y no «Sign in to confirm», que también es el aviso de los vídeos con límite de edad.
leer() {         # leer <ruta> <id>
  local salida
  if salida="$(PYTHONPATH="$1" timeout 60 python -m yt_dlp --no-warnings --no-playlist --skip-download \
      ${SALIDA:+--proxy "$SALIDA"} --js-runtimes node --remote-components ejs:github \
      -f bestaudio --print "AUDIO %(format_id)s" "https://www.youtube.com/watch?v=$2" 2>&1)" \
      && grep -q '^AUDIO ' <<<"$salida"; then return 0; fi
  grep -qiE "not a bot|HTTP Error 429|content isn.{1,3}t available, try again later" <<<"$salida" && return 2
  log "$2: $(grep -m1 ERROR <<<"$salida" | cut -c1-160)"
  return 1
}

# Prueba hasta tres vídeos, distintos cada día, y para en cuanto dos dicen lo mismo. Si los tres discrepan, cuenta
# como bloqueo si alguno lo estaba: que uno se deje leer no quiere decir que se pueda descargar.
probar() {       # probar <ruta> -> 0, 1 o 2, como leer
  local bien=0 mal=0 bloqueados=0 i lista
  read -ra lista <<<"$VIDEOS"
  local n=${#lista[@]} dia="${DIA:-$(date +%j)}"
  for i in 0 1 2; do
    [ "$i" -gt 0 ] && sleep "$PAUSA"
    leer "$1" "${lista[$(( (10#$dia * 3 + i) % n ))]}"
    case $? in 0) bien=$((bien + 1));; 2) bloqueados=$((bloqueados + 1));; *) mal=$((mal + 1));; esac
    [ "$bien" -ge 2 ] && return 0
    [ "$bloqueados" -ge 2 ] && return 2
    [ "$mal" -ge 2 ] && return 1
  done
  return 2
}

# ¿Contesta el proxy del otro extremo del túnel? (con cualquier cosa: solo se le saluda)
responde() {
  python - "$1" <<'PY' 2>/dev/null
import socket, sys, urllib.parse
u = urllib.parse.urlsplit(sys.argv[1])
with socket.create_connection((u.hostname, u.port), 10) as s:
    s.settimeout(10)
    s.sendall(b'GET / HTTP/1.0\r\n\r\n')
    sys.exit(0 if s.recv(16).startswith(b'HTTP') else 1)
PY
}
bien() {
  [ "$CAIDO" -eq 1 ] && exit 3
  exit 0
}
bloqueo() {
  touch "$MARCA"
  log "BLOQUEO: YouTube no deja leer los vídeos desde esta conexión. No es la versión de yt-dlp: sigue ${antes:-la de la imagen}"
  exit 2
}
desbloqueo() {
  [ -e "$MARCA" ] || return 0
  rm -f "$MARCA"
  log "RECUPERADO: YouTube vuelve a dejar leer los vídeos"
}

mkdir -p "$BASE"
if [ -n "$SALIDA" ] && ! responde "$SALIDA"; then
  log "TUNEL: la salida $SALIDA no contesta; se prueba por la conexión propia"
  SALIDA=""; CAIDO=1
fi
antes="$(version_de "$CUR" yt-dlp)"; [ -z "$antes" ] && antes="$(version_de "" yt-dlp)"
log "version en uso antes: ${antes:-desconocida}"

# Candidata en un directorio nuevo: lo que haya sido de una pasada anterior se descarta.
if [ -d "$NEW" ]; then python - "$NEW" <<'PY'
import shutil, sys
shutil.rmtree(sys.argv[1])
PY
fi
if ! python -m pip install --quiet --disable-pip-version-check --no-cache-dir --upgrade --target "$NEW" "yt-dlp[default]"; then
  log "ERROR: pip no pudo descargar la candidata; sigue ${antes:-la de la imagen}"; exit 1
fi
nueva="$(version_de "$NEW" yt-dlp)"; ejs="$(version_de "$NEW" yt-dlp-ejs)"
log "candidata: yt-dlp ${nueva:-?} + yt-dlp-ejs ${ejs:-?}"

if [ "$nueva" = "$antes" ]; then
  probar "$CUR"
  case $? in
    0) desbloqueo; log "ya estaba al dia ($antes) y funciona"; bien;;
    2) bloqueo;;
  esac
  log "AVISO: $antes es la ultima version pero la prueba de extraccion falla"; exit 1
fi

probar "$NEW"
case $? in
  2) bloqueo;;
  0)
    python - "$BASE" <<'PY'
import os, shutil, sys
b = sys.argv[1]; cur, prev, new = (os.path.join(b, n) for n in ("current", "previous", "new"))
if os.path.isdir(prev): shutil.rmtree(prev)
if os.path.isdir(cur): os.rename(cur, prev)
os.rename(new, cur)
PY
    desbloqueo
    log "ACTUALIZADO y comprobado: ${antes:-imagen} -> $nueva (la anterior queda en previous)"
    bien;;
esac

log "ERROR: la candidata $nueva no consigue extraer audio. Se descarta y sigue ${antes:-la de la imagen}"
probar "$CUR"
case $? in
  0) desbloqueo; log "la version en uso sigue funcionando";;
  2) bloqueo;;
  *) log "AVISO: tampoco funciona la version en uso";;
esac
exit 1

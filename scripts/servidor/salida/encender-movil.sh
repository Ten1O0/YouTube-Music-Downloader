#!/usr/bin/env bash
# Enciende la salida por el móvil (plan 41). Dentro del servidor y como root:
#
#   ssh servidor 'sudo -n bash -s' < scripts/servidor/salida/encender-movil.sh
#
# Le da a la app su puerto interno y le enseña a nginx el camino del enlace. El puerto
# no se publica: solo se llega por la web, con una ficha. Guarda una copia y, si algo
# falla, vuelve a ella. Repetirlo no hace nada.
#
# Apagarla: quitar SALIDA_MOVIL_PUERTO de compose.override.yaml y `docker compose up -d app`.
set -euo pipefail

BASE=${BASE:-/srv/docker/public/music}
PUERTO=5001
SELLO=$(date +%Y%m%d%H%M%S)
cd "$BASE"

if grep -q 'SALIDA_MOVIL_PUERTO' compose.override.yaml && grep -q '/api/salida/enlace' nginx.conf; then
    echo "Ya estaba encendida."; exit 0
fi

for f in compose.override.yaml nginx.conf; do cp -p "$f" "$f.bak-$SELLO-movil"; done
echo "  - copia guardada (*.bak-$SELLO-movil)"

sana() {
    for _ in $(seq 1 90); do
        [ "$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q app)" 2>/dev/null)" = healthy ] && return 0
        sleep 1
    done
    return 1
}
# cat y no mv: los dos archivos están montados tal cual en los contenedores
poner() { cat "$1" > "$2"; }
TERMINADO=0
volver() {
    [ "$TERMINADO" = 1 ] && return
    trap - EXIT; set +e
    echo "  Algo ha fallado: se vuelve a la copia."
    for f in compose.override.yaml nginx.conf; do poner "$f.bak-$SELLO-movil" "$f"; done
    docker compose up -d app < /dev/null; sana && docker compose exec -T web nginx -s reload < /dev/null
    exit 1
}
trap volver EXIT

python3 - "$PUERTO" <<'PY'
import sys
puerto = sys.argv[1]

def cambiar(ruta, ancla, nuevo, antes=False):
    texto = open(ruta).read()
    if texto.count(ancla) != 1:
        sys.exit(f'{ruta}: no encuentro dónde ponerlo')
    # Sobre el mismo archivo, sin crear otro
    with open(ruta, 'w') as f:
        f.write(texto.replace(ancla, nuevo + ancla if antes else ancla + nuevo))

cambiar('compose.override.yaml', '      YTDLP_SALIDA: http://salida:8888\n',
        f'      SALIDA_MOVIL_PUERTO: "{puerto}"          # cada móvil, sus descargas (plan 41)\n')
cambiar('nginx.conf', '    location / {\n', f'''    # El enlace de los móviles que hacen de salida (plan 41). Un proxy_set_header aquí
    # anula los de arriba, así que van todos.
    location = /api/salida/enlace {{
        limit_req zone=music burst=10 nodelay;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $real_ip;
        proxy_set_header X-Forwarded-For $real_ip;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
        proxy_pass http://app:{puerto};
    }}

''', antes=True)
PY

docker compose config -q
# Sin < /dev/null se comerían el resto de este guion, que llega por la entrada
docker compose exec -T web nginx -t < /dev/null
docker compose exec -T web grep -q salida/enlace /etc/nginx/conf.d/default.conf < /dev/null
docker compose up -d app < /dev/null
sana
# Al final, con la app ya en marcha: así encuentra su dirección
docker compose exec -T web nginx -s reload < /dev/null
sleep 2
ACTIVA=$(docker compose exec -T app python -c 'import urllib.request;print(urllib.request.urlopen("http://127.0.0.1:5000/api/salida",timeout=5).read().decode())' < /dev/null)
echo "  - la app dice: $ACTIVA"
echo "$ACTIVA" | grep -q 'true'
TERMINADO=1
echo "  OK: salida por el móvil encendida."

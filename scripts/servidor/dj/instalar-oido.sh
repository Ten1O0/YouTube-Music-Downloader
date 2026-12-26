#!/usr/bin/env bash
# Cambia el oído del DJ de Parakeet a Cohere Transcribe 2 (plan 32) en un servidor que ya tiene el DJ. Se lanza allí,
# como root, con esta carpeta ya copiada:
#
#   instalar-oido.sh ORIGEN [BASE] [DATOS]
#     ORIGEN/compose.override.yaml, ORIGEN/oido/servicio.py
#
# El modelo (2,2 GB) lo baja el servidor, con su versión y su huella fijas. Solo reinicia el oído, unos segundos: la app
# no se toca. Si algo falla, vuelve Parakeet, cuya imagen y modelo se conservan. Para volver a mano: dejar
# compose.override.yaml y oido/servicio.py con sus copias .bak-parakeet y repetir `docker compose up -d --no-deps oido`.
set -euo pipefail

ORIGEN=$1; BASE=${2:-/srv/docker/public/music}; DATOS=${3:-/srv/appdata/public/music}
MODELO=cohere-transcribe-2.0-Q8_0.gguf
VERSION=c5ee570b152bafdede71a08da15a10526d889209
SUMA=5541edf296d1c2eac72aa299d653ad750dc1161c8986e1a3df560c3f1507d9ca
cd "$BASE"
[ -e compose.override.yaml ] || { echo "  Falta compose.override.yaml: antes va instalar.sh."; exit 1; }
[ ! -e compose.override.yaml.bak-parakeet ] || { echo "  El cambio ya está hecho: no se toca nada."; exit 1; }

echo "[1/4] El modelo..."
install -d -m 755 "$DATOS/modelos/cohere"
if [ ! -e "$DATOS/modelos/cohere/$MODELO" ]; then
    curl -fsSL --retry 3 -o "$DATOS/modelos/cohere/$MODELO.parte" \
        "https://huggingface.co/handy-computer/cohere-transcribe-2.0-gguf/resolve/$VERSION/$MODELO"
    echo "$SUMA  $DATOS/modelos/cohere/$MODELO.parte" | sha256sum --quiet -c -
    chmod 644 "$DATOS/modelos/cohere/$MODELO.parte"
    mv "$DATOS/modelos/cohere/$MODELO.parte" "$DATOS/modelos/cohere/$MODELO"
fi
echo "$SUMA  $DATOS/modelos/cohere/$MODELO" | sha256sum --quiet -c -

LISTO=0
volver() {
    [ "$LISTO" = "1" ] && return
    set +e
    echo "  Algo ha fallado: vuelve Parakeet."
    docker compose logs --tail 20 oido
    mv compose.override.yaml.bak-parakeet compose.override.yaml
    mv oido/servicio.py.bak-parakeet oido/servicio.py
    docker compose up -d --no-deps oido
}
echo "[2/4] Copiando..."
cp -p oido/servicio.py oido/servicio.py.bak-parakeet
cp -p compose.override.yaml compose.override.yaml.bak-parakeet
trap volver EXIT
install -m 644 "$ORIGEN/oido/servicio.py" oido/
install -m 644 "$ORIGEN/compose.override.yaml" compose.override.yaml
docker compose config --quiet

echo "[3/4] Preparando la imagen..."
docker compose build --quiet oido

echo "[4/4] Arrancando..."
docker compose up -d --no-deps oido
for _ in $(seq 1 90); do
    estado=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q oido)")
    [ "$estado" = "healthy" ] && break
    sleep 1
done
[ "$estado" = "healthy" ]
LISTO=1
echo "  - oido, en marcha"

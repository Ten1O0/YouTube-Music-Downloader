#!/usr/bin/env bash
# Suma la voz del DJ (Kokoro, plan 32, fase 4) a un servidor que ya tiene el modelo y el oído (instalar.sh), y pone al
# día el oído, que ahora dice también cuánto hace de la última palabra. Se lanza
# allí, como root, con esta carpeta ya copiada y el modelo en ella:
#
#   instalar-voz.sh ORIGEN [BASE] [DATOS]
#     ORIGEN/compose.override.yaml, ORIGEN/{oido,voz}/servicio.py, ORIGEN/modelos/kokoro/{model.onnx,voices.bin,tokens.txt,
#     lexicon-zh.txt,espeak-ng-data/}
#
# Solo reinicia el oído, unos segundos. La app se une a ella con el siguiente scripts/deploy.sh. Si algo falla,
# lo deja todo como estaba.
set -euo pipefail

ORIGEN=$1; BASE=${2:-/srv/docker/public/music}; DATOS=${3:-/srv/appdata/public/music}
cd "$BASE"
[ -e compose.override.yaml ] || { echo "  Falta compose.override.yaml: antes va instalar.sh."; exit 1; }
[ ! -e voz ] || { echo "  La voz ya está instalada: no se toca nada."; exit 1; }

echo "[1/4] Comprobando el modelo..."
(cd "$ORIGEN/modelos/kokoro" && sha256sum --quiet -c - <<'SUMAS'
b40f62b166ac8164b0627ef48a0b358eda0985e272fb03ef5252e7206305da11  model.onnx
1c5a5b983d3d50d8586d437a51f3faa2da7919ce76a013c081e65671a3447c29  voices.bin
6ebb6bb288f20f3ae8d004d3c2ca27697da27c037d75e81a60e2a6a663f95425  tokens.txt
902bc2d20ac7c449c5ecbbbb23c89d12119c03ed5b8ed27f114f0260c9e35229  lexicon-zh.txt
SUMAS
)
[ "$(cd "$ORIGEN/modelos/kokoro/espeak-ng-data" && find . -type f | LC_ALL=C sort | xargs -d '\n' sha256sum | sha256sum | cut -d' ' -f1)" \
    = "3984dd9cb661a20c7751a298bb006829e2fcef4aa723c8ce76a2fdd5fa5212a7" ] || { echo "  espeak-ng-data no es el esperado."; exit 1; }

COPIA=compose.override.yaml.bak-voz
LISTO=0
quitar() {
    [ "$LISTO" = "1" ] && return
    set +e
    echo "  Algo ha fallado: se deja todo como estaba."
    docker compose logs --tail 20 voz
    docker compose rm -sf voz
    [ ! -e oido/servicio.py.bak ] || mv oido/servicio.py.bak oido/servicio.py
    [ ! -e "$COPIA" ] || mv "$COPIA" compose.override.yaml
    docker compose up -d --no-deps oido
    rm -rf voz "$DATOS/modelos/kokoro"
}
trap quitar EXIT

echo "[2/4] Copiando..."
cp -p compose.override.yaml "$COPIA"
install -d -m 755 "$DATOS/modelos/kokoro" voz
cp -r "$ORIGEN"/modelos/kokoro/. "$DATOS/modelos/kokoro/"
chown -R root:root "$DATOS/modelos/kokoro"
chmod -R u=rwX,go=rX "$DATOS/modelos/kokoro"
install -m 644 "$ORIGEN/voz/servicio.py" voz/
cp -p oido/servicio.py oido/servicio.py.bak
install -m 644 "$ORIGEN/oido/servicio.py" oido/
install -m 644 "$ORIGEN/compose.override.yaml" compose.override.yaml
docker compose config --quiet

echo "[3/4] Preparando las imágenes..."
docker compose build --quiet voz oido

echo "[4/4] Arrancando..."
docker compose up -d --no-deps voz oido
for servicio in voz oido; do
    for _ in $(seq 1 90); do
        estado=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q "$servicio")")
        [ "$estado" = "healthy" ] && break
        sleep 1
    done
    [ "$estado" = "healthy" ]
    echo "  - $servicio, en marcha"
done
rm -f oido/servicio.py.bak
LISTO=1

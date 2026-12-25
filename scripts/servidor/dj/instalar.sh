#!/usr/bin/env bash
# Pone en marcha el modelo y el oído del DJ en el servidor (plan 32). Se lanza allí, como root, con esta carpeta ya
# copiada y los modelos en ella:
#
#   instalar.sh ORIGEN [BASE] [DATOS]
#     ORIGEN/compose.override.yaml, ORIGEN/oido/servicio.py, ORIGEN/modelos/{lfm3-1.7b.gguf,parakeet/…}
#
# No toca la app: queda igual hasta el siguiente scripts/deploy.sh, que la une a ellos. Si algo falla, quita lo suyo.
# La voz va aparte, después: instalar-voz.sh.
# Para quitar el DJ después: borrar compose.override.yaml y `docker compose up -d --remove-orphans`.
set -euo pipefail

ORIGEN=$1; BASE=${2:-/srv/docker/public/music}; DATOS=${3:-/srv/appdata/public/music}
cd "$BASE"
[ ! -e compose.override.yaml ] || { echo "  Ya hay un compose.override.yaml: no se toca nada."; exit 1; }

echo "[1/4] Comprobando los modelos..."
(cd "$ORIGEN/modelos" && sha256sum --quiet -c - <<'SUMAS'
3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4  lfm3-1.7b.gguf
0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5  parakeet/decoder.int8.onnx
75746d7d8c3c386eb12e4a853f97bc821c577f2635aba078777ed3466c5dfd2f  parakeet/encoder.int8.onnx
cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98  parakeet/joiner.int8.onnx
d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d  parakeet/tokens.txt
SUMAS
)

LISTO=0
quitar() {
    [ "$LISTO" = "1" ] && return
    set +e
    echo "  Algo ha fallado: se quita lo que se había puesto. La app no se ha tocado."
    docker compose logs --tail 20 modelo oido
    docker compose rm -sf modelo oido
    rm -rf compose.override.yaml oido
    docker network rm music_dj
}
trap quitar EXIT

echo "[2/4] Copiando..."
install -d -m 755 "$DATOS/modelos/parakeet" oido
install -m 644 "$ORIGEN/modelos/lfm3-1.7b.gguf" "$DATOS/modelos/"
install -m 644 "$ORIGEN"/modelos/parakeet/*.onnx "$ORIGEN/modelos/parakeet/tokens.txt" "$DATOS/modelos/parakeet/"
install -m 644 "$ORIGEN/oido/servicio.py" oido/
install -m 644 "$ORIGEN/compose.override.yaml" compose.override.yaml
docker compose config --quiet

echo "[3/4] Preparando las imágenes..."
docker compose pull --quiet modelo
docker compose build --quiet oido

echo "[4/4] Arrancando..."
docker compose up -d --no-deps modelo oido
for servicio in modelo oido; do
    for _ in $(seq 1 150); do
        estado=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q "$servicio")")
        [ "$estado" = "healthy" ] && break
        sleep 1
    done
    [ "$estado" = "healthy" ]
    echo "  - $servicio, en marcha"
done
LISTO=1

#!/usr/bin/env bash
# La parte del despliegue que corre DENTRO del servidor, como root. La lanza scripts/deploy.sh; a mano no hace falta.
#
#   aplicar-despliegue.sh TMP BASE SITE ACTUALIZADOR CAMBIA_BACK CAMBIA_DIST CON_APK
#
# Guarda lo que hay, aplica lo nuevo y espera a que la app esté sana. Si no lo consigue, lo deja todo como estaba.
set -euo pipefail

TMP=$1; BASE=$2; SITE=$3; ACTUALIZADOR=$4; CAMBIA_BACK=$5; CAMBIA_DIST=$6; CON_APK=$7
ESPERA_MAX=${ESPERA_MAX:-120}
COPIA="$BASE/.anterior"

cd "$BASE"
rm -rf "$COPIA"
install -d -m 700 "$COPIA"

# La carpeta dist/ está montada en el contenedor: hay que cambiar su contenido, no la carpeta.
# Primero los archivos con huella y al final index.html, para que nadie reciba una página que pide algo que aún no está.
poner_web() {
    local origen=$1
    install -d -m 755 "$SITE/dist/assets"
    cp -R "$origen/assets/." "$SITE/dist/assets/"
    (cd "$origen" && find . -type f ! -path './assets/*' ! -name index.html) | while read -r f; do
        mkdir -p "$(dirname "$SITE/dist/$f")"
        cp "$origen/$f" "$SITE/dist/$f"
    done
    cp "$origen/index.html" "$SITE/dist/index.html"
    # Los archivos con huella de versiones anteriores se quedan un mes: quien tenga la web abierta aún los pide
    (cd "$SITE/dist" && find . -type f \( ! -path './assets/*' -o -mtime +30 \)) | while read -r f; do
        [ -f "$origen/$f" ] || rm -f "$SITE/dist/$f"
    done
    chmod -R u=rwX,go=rX "$SITE/dist"
}

sana() {
    local id estado
    for _ in $(seq 1 "$ESPERA_MAX"); do
        id=$(docker compose ps -q app 2>/dev/null || true)
        estado=$([ -n "$id" ] && docker inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null || echo nada)
        [ "$estado" = "healthy" ] && return 0
        sleep 1
    done
    return 1
}

# Salta con cualquier salida que no sea la buena, también si algo falla dentro de una función
TERMINADO=0
volver() {
    [ "$TERMINADO" = "1" ] && return
    trap - EXIT
    set +e
    echo "  Algo ha fallado: se vuelve a lo que había."
    if [ -f "$COPIA/compose.yaml" ]; then
        docker compose logs --tail 25 app
        cp -p "$COPIA/compose.yaml" compose.yaml
        rm -rf src/backend && cp -Rp "$COPIA/backend" src/backend
        [ -f "$COPIA/actualizador" ] && cat "$COPIA/actualizador" > "$ACTUALIZADOR"
    fi
    [ -d "$COPIA/dist" ] && poner_web "$COPIA/dist"
    [ -f "$COPIA/ytmusic.apk" ] && cp -p "$COPIA/ytmusic.apk" "$SITE/releases/ytmusic.apk"
    if [ -f "$COPIA/compose.yaml" ]; then docker compose up -d; fi
    if sana; then echo "  La versión anterior vuelve a estar en marcha."; else echo "  OJO: la versión anterior tampoco responde. Hay que mirarlo a mano."; fi
    exit 1
}
trap volver EXIT

if [ "$CAMBIA_DIST" = "1" ]; then
    cp -Rp "$SITE/dist" "$COPIA/dist"
    poner_web "$TMP/dist"
    echo "  - web copiada"
fi

if [ "$CON_APK" = "1" ]; then
    if [ -f "$SITE/releases/ytmusic.apk" ]; then cp -p "$SITE/releases/ytmusic.apk" "$COPIA/ytmusic.apk"; fi
    # Copia y cambio de nombre: quien esté descargando la anterior la termina entera
    install -m 644 "$TMP/releases/ytmusic.apk" "$SITE/releases/.ytmusic.apk.nueva"
    mv -f "$SITE/releases/.ytmusic.apk.nueva" "$SITE/releases/ytmusic.apk"
    echo "  - APK copiada"
fi

if [ "$CAMBIA_BACK" = "1" ]; then
    ACTUAL=$(sed -n 's/^ *image: *music-app:\([0-9.]*\) *$/\1/p' compose.yaml)
    [ -n "$ACTUAL" ]
    ULTIMA=$( { echo "$ACTUAL"; docker images music-app --format '{{.Tag}}'; } | grep -E '^[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -1)
    NUEVA="${ULTIMA%.*}.$(( ${ULTIMA##*.} + 1 ))"

    cp -Rp src/backend "$COPIA/backend"
    if [ -f "$ACTUALIZADOR" ]; then cp -p "$ACTUALIZADOR" "$COPIA/actualizador"; fi
    cp -p compose.yaml "$COPIA/compose.yaml"       # el último: su presencia dice que la copia está entera

    rm -rf src/backend
    install -d -m 755 src/backend
    install -m 644 "$TMP"/backend/* src/backend/
    sed "s/^\( *image: *music-app:\)$ACTUAL *\$/\1$NUEVA/" "$COPIA/compose.yaml" > compose.yaml
    grep -q "music-app:$NUEVA" compose.yaml
    echo "  - construyendo music-app:$NUEVA (antes, $ACTUAL)..."
    docker compose build --quiet app
    docker compose up -d
    if [ -f "$COPIA/actualizador" ]; then
        # cat y no sed -i: conserva el dueño y los permisos del archivo
        sed "s/^IMG=music-app:.*/IMG=music-app:$NUEVA/" "$COPIA/actualizador" > "$TMP/actualizador"
        cat "$TMP/actualizador" > "$ACTUALIZADOR"
    fi
fi

sana
TERMINADO=1
echo "  OK: la app está sana."

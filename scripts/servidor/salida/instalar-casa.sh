#!/usr/bin/env bash
# El lado de casa del túnel de las descargas (plan 34). Se lanza en el servidor, como root:
#   instalar-casa.sh DIRECCION_DEL_VPS "ssh-ed25519 AAAA…"     la clave de SÍ MISMO del VPS (su host key)
#
# Crea la clave (no sale nunca de aquí), apunta a quién se conecta y enseña la parte pública, que es lo que pide
# instalar-vps.sh. El contenedor va en compose.override.yaml. No abre puertos ni cambia el cortafuegos.
set -euo pipefail
VPS=$1; HUELLA=$2; BASE=${BASE:-/srv/docker/public/music}
D=$BASE/secrets/salida
[ ! -e "$D" ] || { echo "  Ya existe $D: no se toca nada."; exit 1; }
install -d -m 500 -o 10004 -g 10004 "$D"
ssh-keygen -q -t ed25519 -N '' -C salida-music -f "$D/clave"
printf '%s %s\n' "$VPS" "$HUELLA" > "$D/known_hosts"
cat > "$D/config" <<C
Host vps
    HostName $VPS
    User music-salida
    IdentityFile /ssh/clave
    IdentitiesOnly yes
    UserKnownHostsFile /ssh/known_hosts
    StrictHostKeyChecking yes
    BatchMode yes
    SessionType none
    RequestTTY no
    ExitOnForwardFailure yes
    ConnectTimeout 15
    ServerAliveInterval 15
    ServerAliveCountMax 3
    LocalForward 0.0.0.0:8888 127.0.0.1:8888
C
chown 10004:10004 "$D"/*
chmod 400 "$D"/*
cat "$D/clave.pub"

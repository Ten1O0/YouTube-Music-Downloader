#!/usr/bin/env bash
# La salida de las descargas, en el VPS (plan 34). Se lanza allí, como root:
#   instalar-vps.sh "ssh-ed25519 AAAA… salida-music"     la clave pública que ha creado instalar-casa.sh
#
# Deja dos cosas, y ningún puerto nuevo abierto a internet:
#   - music-salida.service: un proxy que solo escucha en 127.0.0.1:8888 y solo deja ir a YouTube por HTTPS.
#   - el usuario «music-salida» de SSH: entra con esa clave y lo único que puede hacer es llegar a ese proxy. Sin
#     consola, sin archivos y sin abrir nada en sentido contrario, hacia la casa.
#
# Para quitarlo todo:
#   systemctl disable --now music-salida; rm /etc/systemd/system/music-salida.service /etc/ssh/sshd_config.d/90-music-salida.conf
#   systemctl daemon-reload; systemctl reload ssh; userdel music-salida; rm -r /etc/music-salida; apt-get purge tinyproxy tinyproxy-bin
set -euo pipefail
CLAVE=$1
[[ "$CLAVE" =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ [A-Za-z0-9._-]+)?$ ]] || { echo "  ERROR: no parece una clave pública ed25519."; exit 1; }
[ ! -e /etc/music-salida ] || { echo "  Ya está instalada: no se toca nada."; exit 1; }
SSHD=/etc/ssh/sshd_config.d/90-music-salida.conf
UNIDAD=/etc/systemd/system/music-salida.service
antes=$(sshd -T)

LISTO=0
quitar() {
    [ "$LISTO" = 1 ] && return
    set +e
    echo "  Algo ha fallado: se quita lo que se había puesto."
    systemctl disable --now music-salida 2>/dev/null
    rm -f "$SSHD" "$UNIDAD"; rm -rf /etc/music-salida
    systemctl daemon-reload; sshd -t && systemctl reload ssh
    id music-salida >/dev/null 2>&1 && userdel music-salida
}
trap quitar EXIT

echo "[1/4] El programa (su servicio de serie queda anulado: escucharía en todas partes)..."
systemctl mask tinyproxy.service >/dev/null 2>&1
DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1 apt-get install -y -qq --no-install-recommends tinyproxy >/dev/null

echo "[2/4] El proxy, solo hacia YouTube..."
install -d -m 755 /etc/music-salida
cat > /etc/music-salida/proxy.conf <<'C'
Port 8888
Listen 127.0.0.1
Allow 127.0.0.1
Timeout 120
MaxClients 60
LogLevel Error
DisableViaHeader Yes
ConnectPort 443
Filter "/etc/music-salida/permitidos"
FilterExtended On
FilterCaseSensitive Off
FilterDefaultDeny Yes
C
cat > /etc/music-salida/permitidos <<'C'
^([a-z0-9-]+\.)*youtube\.com$
^([a-z0-9-]+\.)*googlevideo\.com$
^([a-z0-9-]+\.)*ytimg\.com$
^youtu\.be$
^youtubei\.googleapis\.com$
C
cat > "$UNIDAD" <<'C'
[Unit]
Description=Salida de las descargas de music (solo YouTube, solo desde 127.0.0.1)
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/bin/tinyproxy -d -c /etc/music-salida/proxy.conf
Restart=always
RestartSec=5
DynamicUser=yes
User=music-proxy
# Aunque el programa tuviera un fallo, no podría ver ni tocar nada del VPS
NoNewPrivileges=yes
CapabilityBoundingSet=
ProtectSystem=strict
ProtectHome=yes
ProtectProc=invisible
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectKernelLogs=yes
ProtectControlGroups=yes
ProtectClock=yes
ProtectHostname=yes
RestrictNamespaces=yes
RestrictRealtime=yes
RestrictSUIDSGID=yes
LockPersonality=yes
MemoryDenyWriteExecute=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
SystemCallArchitectures=native
SystemCallFilter=@system-service
SystemCallFilter=~@privileged
SystemCallErrorNumber=EPERM
SocketBindAllow=ipv4:tcp:8888
SocketBindDeny=any
IPAddressDeny=10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 169.254.0.0/16 100.64.0.0/10 fc00::/7 fe80::/10
InaccessiblePaths=-/var/www -/etc/wireguard -/etc/letsencrypt -/opt/psa
MemoryMax=128M
TasksMax=100

[Install]
WantedBy=multi-user.target
C
systemctl daemon-reload
systemctl enable --quiet --now music-salida
sleep 1; systemctl is-active --quiet music-salida

echo "[3/4] El usuario de SSH..."
useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin music-salida
printf 'restrict,port-forwarding,permitopen="127.0.0.1:8888" %s\n' "$CLAVE" > /etc/music-salida/clave_autorizada
chmod 644 /etc/music-salida/*
cat > "$SSHD" <<'C'
# La salida de las descargas de music (plan 34): llegar a 127.0.0.1:8888 y nada más
Match User music-salida
    AuthorizedKeysFile /etc/music-salida/clave_autorizada
    AuthenticationMethods publickey
    AllowTcpForwarding local
    PermitOpen 127.0.0.1:8888
    PermitListen none
    AllowStreamLocalForwarding no
    AllowAgentForwarding no
    X11Forwarding no
    PermitTunnel no
    PermitTTY no
    PermitUserRC no
    GatewayPorts no
    MaxSessions 0
    ForceCommand /usr/sbin/nologin
C
chmod 644 "$SSHD"
sshd -t
# Para todos los demás, SSH tiene que quedar exactamente como estaba
[ "$antes" = "$(sshd -T)" ] || { echo "  ERROR: cambiaría el SSH de los demás."; exit 1; }
[ "$(sshd -T -C user=root,host=x,addr=203.0.113.9)" = "$antes" ] || { echo "  ERROR: cambiaría el SSH de root."; exit 1; }
systemctl reload ssh

echo "[4/4] Comprobando que solo escucha dentro..."
[ "$(ss -Hltn 'sport = :8888' | awk '{print $4}')" = "127.0.0.1:8888" ]
LISTO=1
echo "  OK."

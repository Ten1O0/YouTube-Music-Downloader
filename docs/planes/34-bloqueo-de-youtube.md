# 34 · YouTube bloquea la conexión de casa

**Origen:** varios usuarios no podían descargar (2026-12-23) · **Prioridad:** 🔴 Crítico
**Estado:** descargas por el VPS en marcha · **la solución a partir de febrero está sin decidir**

> **Para revisar antes del 4 de febrero de 2027**, cuando se cierra el VPS. Ese día
> las descargas vuelven a depender solo de la conexión de casa.

## El problema

- YouTube contesta «Sign in to confirm you're not a bot» en casi todos los vídeos.
  Desde la mañana del 23 no se completó ninguna descarga. Buscar sí funcionaba.
- **Es la conexión, no la app:** el mismo vídeo, con la misma versión de yt-dlp, se lee
  desde el VPS y no desde casa, ni en el servidor ni en otro equipo.
- **No se sabe qué lo provocó.** Pudieron influir las descargas de todos los usuarios,
  que desde diciembre salen por casa, y las pruebas del DJ de esos días.
- **Nadie avisó:** la comprobación diaria usaba siempre el mismo vídeo, uno de los pocos
  que YouTube seguía dejando leer.

## Lo que hay ahora

Las peticiones a YouTube salen por el VPS. Si ahí las bloquean o el túnel se cae, la
app prueba sola por casa, y el usuario no lo nota.

```
app (casa) ──► contenedor «salida» ══ túnel SSH cifrado ══► VPS, 127.0.0.1:8888 ──► YouTube
     └──────────────── de reserva, por la conexión de casa ────────────────────────► YouTube
```

- **Se pide menos:** antes cada canción se leía dos veces; ahora, una.
- **La comprobación diaria** prueba hasta tres vídeos distintos por el túnel, y avisa si
  YouTube bloquea, si el túnel no responde o si yt-dlp está roto.

### Seguridad

- **Un solo sentido.** El túnel lo abre la casa. El VPS no puede entrar en ella, ni
  aunque alguien se hiciera con él.
- **Ningún puerto nuevo** a internet en ninguno de los dos, y sus cortafuegos no cambian.
- **La clave solo sirve para esto:** ni consola, ni archivos, ni otros puertos del VPS.
- **El proxy solo va a YouTube**, por HTTPS. El resto de internet y los servicios del
  propio VPS están cerrados.
- **En casa solo lo ve la app.** La clave privada se creó en el servidor y no sale de ahí;
  la dirección del VPS tampoco está en el repositorio.

Se probó a saltarse cada uno de esos límites y ninguno cedió.

### Piezas

| Dónde | Qué |
|---|---|
| `backend/salida.py` | elige la salida y cambia a la otra si falla (`YTDLP_SALIDA`) |
| `scripts/servidor/salida/instalar-casa.sh` | crea la clave en casa |
| `scripts/servidor/salida/instalar-vps.sh` | proxy y usuario del VPS; arriba dice cómo quitarlo |
| `scripts/servidor/dj/compose.override.yaml` | el contenedor `salida` |
| `scripts/servidor/ytdlp/` | la comprobación diaria |

**Para apagarlo:** quitar `YTDLP_SALIDA` del `compose.override.yaml` del servidor y
repetir `docker compose up -d`. Todo vuelve a salir por casa.

## A partir de febrero: ideas por revisar

No hay ninguna solución definitiva: YouTube cambia a menudo. **El usuario prefiere
evitar pagar otro VPS** en lo posible, así que el orden para probarlas es este:

### 0. Que cada móvil salga por su conexión (probado el 2026-12-27: funciona)

En la APK, el móvil haría de salida para sus propias descargas: yt-dlp sigue en el servidor y
su conexión con YouTube pasa por el móvil. Si falla, el VPS y luego la casa. Desde el navegador
no se puede: seguiría como ahora.

- **A favor:** gratis, reparte las peticiones y no hay que publicar una APK cuando cambia YouTube.
- **En contra:** unos 12 MB de datos por canción en lugar de 4 (por eso, solo con Wi-Fi salvo que
  se active), y YouTube podría limitar también la conexión del usuario, que tiene que saberlo.
- **Probado** con un móvil por USB y sus datos móviles: 10 de 10 canciones, entre 19 y 57
  segundos cada una (el Mac hacía de servidor). Es una sola tarde y una sola operadora: no
  prueba que YouTube no limite más adelante a quien descargue mucho.
- **Construido y publicado** con la 2.9.0, apagado en el servidor: [plan 41](41-salida-por-el-movil.md).

### 1. Solo la casa, pidiendo menos

Gratis. Ya se lee cada vídeo una vez en lugar de dos, y con las descargas saliendo por
el VPS la conexión de casa descansa hasta febrero. **Antes de cerrar el VPS hay que
comprobar si el bloqueo se ha levantado.** Si vuelve, se pueden espaciar más las
descargas. También se puede reiniciar el router, por si la operadora da otra IP: la web
va por Cloudflare y debería volver sola, pero la VPN de casa podría necesitar la IP nueva.

### 2. Una cuenta de Google secundaria

Gratis. El usuario conserva una creada para otra prueba. yt-dlp admite usar su sesión.

- **A favor:** iniciar sesión es justo lo que pide YouTube.
- **Se puede perder:** los autores de yt-dlp avisan de que
  [YouTube puede suspender la cuenta](https://github.com/yt-dlp/yt-dlp/wiki/Extractors).
  Con las descargas de todos los usuarios en una sola, el riesgo sube.
- **Caduca sin fecha fija**, y hay que renovarla a mano.
- **Puede no bastar** si la conexión está muy marcada. Está sin probar.
- **Cómo usarla:** solo cuando fallen las demás salidas, para gastarla poco.
- **La sesión es una llave de la cuenta:** nunca en el repositorio ni en un chat, y en el
  servidor solo legible por la app. La cuenta no debe tener nada personal.

Para probarla: 3 o 4 descargas espaciadas desde un equipo de casa, sin tocar el servidor.
La sesión se saca de una ventana privada que se cierra sin cerrar sesión; los pasos están
en la [guía de yt-dlp](https://github.com/yt-dlp/yt-dlp/wiki/Extractors).

### 3. Otro VPS pequeño, solo como salida

El último recurso: unos 5 € al mes más IVA
([IONOS](https://www.ionos.es/servidores/vps), [Hetzner](https://www.hetzner.com/cloud/);
precios de diciembre de 2026). El túnel se pasa a él con los mismos dos scripts. Antes de
pagar más de un mes, comprobar que YouTube no lo bloquea: pasa a menudo con los VPS.

### Descartado por ahora

- **PO tokens:** según
  [sus propios autores](https://github.com/Brainicism/bgutil-ytdlp-pot-provider), no
  saltan los bloqueos por conexión.

## Qué mirar para decidir

- Los avisos «YouTube bloquea las descargas» y «vuelve a funcionar».
- En los registros de la app, las líneas «La salida … descansa»: dicen cada vez que
  una de las dos conexiones falla y por qué.

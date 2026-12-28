"""
La salida por el móvil (plan 41): las descargas de quien usa la app de Android
salen a YouTube por su propia conexión, y no por la de todos.

    yt-dlp ──CONNECT──▶ puerta (127.0.0.1) ──WebSocket cifrado──▶ app ──▶ YouTube

- La app llama a la nube, nunca al revés: el móvil no abre ningún puerto.
- Se entra con una ficha de un solo uso que caduca al minuto. Cada enlace tiene
  su propia clave interna: una descarga solo puede salir por el móvil que la pidió.
- La puerta solo escucha dentro de esta máquina y solo deja pasar YouTube por
  HTTPS. La app comprueba lo mismo por su lado. Lo que viaja va cifrado de punta
  a punta entre yt-dlp y YouTube: el móvil no lo puede leer ni cambiar.
- El móvil solo contesta a lo que se le pide: no puede abrir nada aquí.

Mensajes del enlace: tipo (1 byte), número de conexión (4 bytes) y contenido.
Cada lado manda como mucho VENTANA bytes sin que el otro diga que los ha
gastado (CREDITO), para que una conexión lenta no llene la memoria.

Sin Flask. Vive en un hilo propio; apagada si no se le da un puerto.
"""

import asyncio
import base64
import binascii
import contextlib
import hmac
import logging
import re
import secrets
import struct
import threading
import time

ABRIR, ABIERTA, DATOS, CERRAR, CREDITO = 1, 2, 3, 4, 5
VENTANA = 512 * 1024
# Lo que de verdad se deja tener de camino desde el móvil: con más, en una subida
# lenta la respuesta a los latidos esperaba detrás de los datos y se daba por muerto
EN_CAMINO = 128 * 1024
TROZO = 32 * 1024
MAX_MENSAJE = 64 * 1024
CADUCIDAD_FICHA = 60
MAX_FICHAS = 500
MAX_ENLACES = 60
MAX_CONEXIONES = 24
ESPERA_ABRIR = 30
OCIO = 180
LATIDO = 20
# Sin que llegue nada con algo a medias, el móvil se ha ido
CALLADO = 60
RUTA = '/api/salida/enlace'

_CABECERA = struct.Struct('!BI')
_DESTINO = re.compile(r'(?:[a-z0-9-]+\.)*(?:youtube\.com|googlevideo\.com|ytimg\.com|youtubei\.googleapis\.com):443', re.IGNORECASE)

_log = logging.getLogger(__name__)


def permitido(destino):
    """¿Es YouTube, por HTTPS? `destino`: «host:puerto»."""
    return len(destino) < 260 and _DESTINO.fullmatch(destino) is not None


class ErrorDeEnlace(Exception):
    """La app ha mandado algo que no toca: se corta el enlace."""


class _Conexion:
    def __init__(self, ventana=VENTANA):
        self.abierta = asyncio.get_running_loop().create_future()
        self.llegado = asyncio.Queue()
        self.sin_gastar = 0          # lo recibido del móvil que aún no se ha entregado
        self.retenido = max(0, ventana - EN_CAMINO)   # crédito que no se le devuelve: su ventana encoge hasta EN_CAMINO
        self.credito = VENTANA       # lo que aún se le puede mandar
        self.hay_credito = asyncio.Event()
        self.hay_credito.set()


class _Enlace:
    """Un móvil conectado."""

    def __init__(self, ws):
        self.ws = ws
        # Con cuánto crédito empieza la app: las de antes de la 2.9.1 no lo dicen
        dicho = ws.request.headers.get('X-Ventana', '')
        self.ventana = min(VENTANA, int(dicho)) if dicho.isascii() and dicho.isdigit() and len(dicho) < 8 else VENTANA
        self.clave = secrets.token_urlsafe(24)
        self.conexiones = {}
        self.ultima = 0
        self.usado = self.oido = self.desde = time.monotonic()
        self.bytes = 0

    async def mandar(self, tipo, numero, contenido=b''):
        await self.ws.send(_CABECERA.pack(tipo, numero) + contenido)

    def recibir(self, mensaje):
        """Reparte un mensaje del móvil. Los de conexiones ya cerradas se ignoran: llegan tarde."""
        if not isinstance(mensaje, bytes) or len(mensaje) < _CABECERA.size:
            raise ErrorDeEnlace('mensaje mal formado')
        self.oido = time.monotonic()
        self.bytes += len(mensaje)
        tipo, numero = _CABECERA.unpack_from(mensaje)
        contenido = mensaje[_CABECERA.size:]
        c = self.conexiones.get(numero)
        if c is None:
            return
        if tipo == DATOS:
            c.sin_gastar += len(contenido)
            if c.sin_gastar > VENTANA:
                raise ErrorDeEnlace('más datos de los acordados')
            c.llegado.put_nowait(contenido)
        elif tipo == ABIERTA:
            if not c.abierta.done():
                c.abierta.set_result(True)
        elif tipo == CERRAR:
            if not c.abierta.done():
                c.abierta.set_result(False)
            c.llegado.put_nowait(b'')
            c.hay_credito.set()
        elif tipo == CREDITO:
            if len(contenido) != 4:
                raise ErrorDeEnlace('crédito mal formado')
            c.credito = min(VENTANA, c.credito + struct.unpack('!I', contenido)[0])
            c.hay_credito.set()
        else:
            raise ErrorDeEnlace('mensaje desconocido')

    def soltar(self):
        for c in self.conexiones.values():
            if not c.abierta.done():
                c.abierta.set_result(False)
            c.llegado.put_nowait(b'')
            c.hay_credito.set()


class SalidasMovil:
    def __init__(self, reloj=time.monotonic):
        self._reloj = reloj
        self._lock = threading.Lock()
        self._fichas = {}       # ficha sin usar -> cuándo caduca
        self._enlaces = {}      # ficha usada -> _Enlace
        self._por_clave = {}
        self._puerta = None
        self.activa = False

    # ─── Lo que usa la API, desde cualquier hilo ───

    def nueva_ficha(self):
        """Una ficha para conectarse, o None si no se puede ahora."""
        if not self.activa:
            return None
        with self._lock:
            ahora = self._reloj()
            self._fichas = {f: hasta for f, hasta in self._fichas.items() if hasta > ahora}
            if len(self._fichas) >= MAX_FICHAS or len(self._enlaces) >= MAX_ENLACES:
                return None
            ficha = secrets.token_urlsafe(32)
            self._fichas[ficha] = ahora + CADUCIDAD_FICHA
            return ficha

    def proxy_de(self, ficha):
        """Por dónde tiene que salir yt-dlp para usar ese móvil, o '' si no está conectado."""
        if not self.activa or not isinstance(ficha, str):
            return ''
        with self._lock:
            enlace = self._enlaces.get(ficha)
        return f'http://movil:{enlace.clave}@127.0.0.1:{self._puerta}' if enlace else ''

    def _gastar(self, ficha):
        with self._lock:
            return self._fichas.pop(ficha, 0) > self._reloj()

    # ─── El enlace con cada móvil ───

    async def _atender_movil(self, ws):
        from websockets.exceptions import ConnectionClosed
        ficha = (ws.request.headers.get('Authorization') or '').removeprefix('Bearer ')
        if ws.request.path != RUTA or not self._gastar(ficha):
            await ws.close(4401, 'ficha no válida')
            return
        enlace = _Enlace(ws)
        with self._lock:
            if len(self._enlaces) >= MAX_ENLACES:
                enlace = None
            else:
                self._enlaces[ficha] = enlace
                self._por_clave[enlace.clave] = enlace
        if enlace is None:
            await ws.close(4429, 'ocupado')
            return
        ocio = asyncio.create_task(self._cerrar_ociosa(enlace))
        try:
            # Desde aquí la app sabe que ya se puede salir por ella
            await enlace.mandar(ABIERTA, 0)
            async for mensaje in ws:
                enlace.recibir(mensaje)
        except ErrorDeEnlace as e:
            _log.warning('Enlace con un móvil cortado: %s', e)
            await ws.close(4400, 'no se entiende')
        except (ConnectionClosed, OSError):
            pass
        finally:
            ocio.cancel()
            # Cuánto y por qué, sin decir de quién: sin esto no se sabía por qué fallaba una descarga
            _log.warning('Enlace con un móvil cerrado (%s%s): %d KB en %d s, %d conexiones, %d a medias',
                         ws.close_code, f' {ws.close_reason}' if ws.close_reason else '', enlace.bytes // 1024,
                         time.monotonic() - enlace.desde, enlace.ultima, len(enlace.conexiones))
            with self._lock:
                self._enlaces.pop(ficha, None)
                self._por_clave.pop(enlace.clave, None)
            enlace.soltar()

    async def _cerrar_ociosa(self, enlace):
        while True:
            await asyncio.sleep(min(OCIO, CALLADO) / 4)
            ahora = time.monotonic()
            if not enlace.conexiones and ahora - enlace.usado > OCIO:
                await enlace.ws.close(1000, 'sin uso')
                return
            if enlace.conexiones and ahora - max(enlace.oido, enlace.usado) > CALLADO:
                await enlace.ws.close(1001, 'no contesta')
                return

    # ─── La puerta por la que entra yt-dlp ───

    def _enlace_de(self, lineas):
        """El móvil que corresponde a la clave de la cabecera, o None."""
        for linea in lineas:
            nombre, _, valor = linea.partition(':')
            if nombre.strip().lower() == 'proxy-authorization':
                try:
                    clave = base64.b64decode(valor.strip().removeprefix('Basic ')).decode().partition(':')[2]
                except (binascii.Error, UnicodeDecodeError):
                    return None
                with self._lock:
                    return next((e for c, e in self._por_clave.items() if hmac.compare_digest(c.encode(), clave.encode())), None)
        return None

    async def _atender_ytdlp(self, lector, escritor):
        try:
            try:
                cabecera = await asyncio.wait_for(lector.readuntil(b'\r\n\r\n'), 10)
            except (asyncio.TimeoutError, asyncio.IncompleteReadError, asyncio.LimitOverrunError):
                return
            lineas = cabecera.decode('latin-1').split('\r\n')
            orden = lineas[0].split(' ')
            enlace = self._enlace_de(lineas[1:])
            if enlace is None:
                await _responder(escritor, '407 Proxy Authentication Required')
            elif len(orden) != 3 or orden[0] != 'CONNECT' or not permitido(orden[1]):
                await _responder(escritor, '403 Forbidden')
            elif len(enlace.conexiones) >= MAX_CONEXIONES:
                await _responder(escritor, '503 Service Unavailable')
            else:
                await self._unir(enlace, orden[1].lower().rpartition(':')[0], lector, escritor)
        except OSError:
            pass
        finally:
            escritor.close()

    async def _unir(self, enlace, host, lector, escritor):
        enlace.ultima += 1
        numero, c = enlace.ultima, _Conexion(enlace.ventana)
        enlace.conexiones[numero] = c
        enlace.usado = time.monotonic()
        try:
            await enlace.mandar(ABRIR, numero, host.encode())
            try:
                abierta = await asyncio.wait_for(c.abierta, ESPERA_ABRIR)
            except asyncio.TimeoutError:
                abierta = False
            if not abierta:
                await _responder(escritor, '502 Bad Gateway')
                return
            await _responder(escritor, '200 Connection established')
            tareas = [asyncio.create_task(self._hacia_movil(enlace, numero, c, lector)),
                      asyncio.create_task(self._desde_movil(enlace, numero, c, escritor))]
            await asyncio.wait(tareas, return_when=asyncio.FIRST_COMPLETED)
            for t in tareas:
                t.cancel()
            await asyncio.gather(*tareas, return_exceptions=True)
        finally:
            enlace.conexiones.pop(numero, None)
            enlace.usado = time.monotonic()
            with contextlib.suppress(Exception):
                await enlace.mandar(CERRAR, numero)

    @staticmethod
    async def _hacia_movil(enlace, numero, c, lector):
        while trozo := await lector.read(TROZO):
            while c.credito < len(trozo):
                c.hay_credito.clear()
                await c.hay_credito.wait()
                if numero not in enlace.conexiones:
                    return
            c.credito -= len(trozo)
            await enlace.mandar(DATOS, numero, trozo)

    @staticmethod
    async def _desde_movil(enlace, numero, c, escritor):
        while trozo := await c.llegado.get():
            escritor.write(trozo)
            await escritor.drain()
            c.sin_gastar -= len(trozo)
            devuelto = max(0, len(trozo) - c.retenido)
            c.retenido -= len(trozo) - devuelto
            if devuelto:
                await enlace.mandar(CREDITO, numero, struct.pack('!I', devuelto))

    # ─── Arranque ───

    def arrancar(self, puerto, host='0.0.0.0'):  # noqa: S104 - dentro del contenedor, sin publicar: solo llega nginx
        """Se pone en marcha en un hilo propio. Devuelve si está lista."""
        lista = threading.Event()
        threading.Thread(target=lambda: asyncio.run(self._servir(puerto, host, lista)), name='salida-movil', daemon=True).start()
        lista.wait(5)
        return self.activa

    async def _servir(self, puerto, host, lista):
        from websockets.asyncio.server import serve
        try:
            puerta = await asyncio.start_server(self._atender_ytdlp, '127.0.0.1', 0, limit=8192)
            async with serve(self._atender_movil, host, puerto, max_size=MAX_MENSAJE, max_queue=32,
                             compression=None, ping_interval=LATIDO, ping_timeout=None, server_header=None):
                self._puerta = puerta.sockets[0].getsockname()[1]
                self.activa = True
                lista.set()
                await asyncio.Future()
        except OSError:
            _log.exception('La salida por el móvil no se ha podido abrir')
        finally:
            self.activa = False
            lista.set()


async def _responder(escritor, estado):
    escritor.write(f'HTTP/1.1 {estado}\r\n\r\n'.encode())
    await escritor.drain()


salidas_movil = SalidasMovil()

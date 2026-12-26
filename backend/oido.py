"""
El micrófono del DJ (plan 32, fase 3): de lo que se le dice a texto.

La app graba unos segundos y los manda; aquí se pasan a sonido sin comprimir con
ffmpeg y se los entiende Cohere Transcribe 2, en un servicio de la misma máquina
(scripts/servidor/dj/oido). El audio no se guarda: vive en memoria lo que tarda
en leerse, y a nadie de fuera le llega.

Sin Flask, para poder probarlo sin servidor ni modelo. Todo lo que falla es
`AudioNoValido` (lo que ha llegado no es una grabación) o `OidoNoDisponible`.
"""

import base64
import binascii
import os
import re
import subprocess
import tempfile
import threading

MAX_AUDIO = 1_200_000       # bytes: de sobra para 20 s con cualquier navegador
MAX_SEGUNDOS = 20
FRECUENCIA = 16_000
MINIMO_PCM = FRECUENCIA * 2 * 3 // 10     # 0,3 s: menos no es una palabra
MAX_TEXTO = 200

ESPERA_TURNO = 4
ESPERA_FFMPEG = 6
ESPERA_OIDO = 8


class AudioNoValido(ValueError):
    """Lo que ha llegado no es una grabación que se pueda leer."""


class OidoNoDisponible(RuntimeError):
    """El servicio que entiende la voz no está, está ocupado o ha fallado."""


def formato(audio):
    """El lector de ffmpeg que toca, por los primeros bytes. No se deja que lo adivine él."""
    if audio[:4] == b'\x1a\x45\xdf\xa3':
        return 'matroska'
    if audio[:4] == b'OggS':
        return 'ogg'
    if audio[4:8] == b'ftyp':
        return 'mov'
    raise AudioNoValido('Formato de audio no válido')


def descodificar(valor):
    """El audio que viene en base64, con su tope."""
    if not isinstance(valor, str) or not valor or len(valor) > MAX_AUDIO * 4 // 3 + 4:
        raise AudioNoValido('Falta el audio, o es demasiado largo')
    try:
        audio = base64.b64decode(valor, validate=True)
    except (binascii.Error, ValueError) as e:
        raise AudioNoValido('Audio no válido') from e
    formato(audio)
    return audio


def _en_memoria():
    """Una carpeta que es memoria: así la grabación no toca el disco. Donde no exista, la temporal."""
    memoria = '/dev/shm'  # noqa: S108 - NamedTemporaryFile pone un nombre al azar que solo lee quien lo crea
    return memoria if os.access(memoria, os.W_OK) else None


def a_pcm(audio, ffmpeg='ffmpeg'):
    """Sonido sin comprimir, un canal a 16 kHz. Con archivo y no por tubería: el mp4 de Safari hay que recorrerlo."""
    with tempfile.NamedTemporaryFile(prefix='dj-', dir=_en_memoria()) as f:
        f.write(audio)
        f.flush()
        orden = [ffmpeg, '-nostdin', '-v', 'error', '-protocol_whitelist', 'file,pipe', '-f', formato(audio), '-i', f.name,
                 '-map', '0:a:0', '-t', str(MAX_SEGUNDOS), '-ac', '1', '-ar', str(FRECUENCIA), '-f', 's16le', 'pipe:1']
        try:
            salida = subprocess.run(  # noqa: S603 - orden fija; del cliente solo viene el contenido del archivo
                orden, capture_output=True, timeout=ESPERA_FFMPEG, check=True).stdout
        except (subprocess.SubprocessError, OSError) as e:
            raise AudioNoValido('No se pudo leer el audio') from e
    return salida


def limpiar(texto):
    """Lo oído, en una línea y con tope. Sin ninguna letra ni número (ruido, un suspiro), nada."""
    linea = re.sub(r'\s+', ' ', texto).strip() if isinstance(texto, str) else ''
    if not re.search(r'\w', linea):
        return ''
    if len(linea) <= MAX_TEXTO:
        return linea
    return linea[:MAX_TEXTO].rsplit(' ', 1)[0]


def respuesta(datos):
    """Lo que contesta el servicio, comprobado."""
    texto = limpiar(datos.get('texto'))
    callado = datos.get('callado')
    vale = texto and isinstance(callado, (int, float)) and not isinstance(callado, bool) and 0 <= callado <= MAX_SEGUNDOS
    return {'texto': texto, 'callado': callado if vale else None}


class Oido:
    """`enviar(pcm, espera)` pregunta al servicio y devuelve su respuesta: {texto, callado}."""

    def __init__(self, enviar, convertir=a_pcm, turno=ESPERA_TURNO, espera=ESPERA_OIDO):
        self._enviar = enviar
        self._convertir = convertir
        self._turno = turno
        self._espera = espera
        self._uno = threading.Semaphore(1)

    def oir(self, valor):
        """
        { texto, callado } de una grabación en base64. Sin entender nada, texto vacío.
        `callado`: segundos desde la última palabra, para saber si se ha terminado de hablar.
        """
        audio = descodificar(valor)
        if not self._uno.acquire(timeout=self._turno):
            raise OidoNoDisponible('ocupado')
        try:
            pcm = self._convertir(audio)
            if len(pcm) < MINIMO_PCM:
                return {'texto': '', 'callado': None}
            try:
                return respuesta(self._enviar(pcm, self._espera))
            except OidoNoDisponible:
                raise
            except Exception as e:
                raise OidoNoDisponible(type(e).__name__) from e
        finally:
            self._uno.release()

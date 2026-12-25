"""
La voz del DJ (plan 32, fase 4): de lo que dice a sonido.

Kokoro lo lee en un servicio de la misma máquina (scripts/servidor/dj/voz) y
aquí se deja a un volumen parejo y en mp3, que pesa ocho veces menos. Las frases
se repiten (los nombres de los estilos), así que las últimas quedan en memoria;
en el disco, nada.

Sin Flask, para poder probarlo sin servidor ni modelo. Todo lo que falla es
`FraseNoValida` (lo que ha llegado no se puede leer) o `VozNoDisponible`.
"""

import re
import subprocess
import threading
from collections import OrderedDict

MAX_FRASE = 240
FRECUENCIA_VOZ = 24_000
GUARDADAS = 64

ESPERA_TURNO = 5
ESPERA_VOZ = 10
ESPERA_FFMPEG = 6


class FraseNoValida(ValueError):
    """No es una frase que se pueda leer."""


class VozNoDisponible(RuntimeError):
    """El servicio de la voz no está, está ocupado o ha fallado."""


def frase(valor):
    """La frase, en una línea y sin comillas ni signos que la voz leería raro."""
    if not isinstance(valor, str) or len(valor) > MAX_FRASE:
        raise FraseNoValida('Falta la frase, o es demasiado larga')
    limpia = re.sub(r'[«»“”"<>{}\[\]|*_#\x00-\x1f\x7f]+', ' ', valor)
    limpia = re.sub(r'\s+', ' ', limpia).strip()
    limpia = re.sub(r' ([.,;:!?…])', r'\1', limpia)
    if not re.search(r'\w', limpia):
        raise FraseNoValida('La frase está vacía')
    return limpia


def a_mp3(pcm, ffmpeg='ffmpeg'):
    """De sonido sin comprimir a mp3, al volumen de una canción igualada y sin silencio al principio."""
    orden = [ffmpeg, '-nostdin', '-v', 'error', '-f', 's16le', '-ar', str(FRECUENCIA_VOZ), '-ac', '1', '-i', 'pipe:0',
             '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-15:TP=-1.5:LRA=7',
             '-ar', str(FRECUENCIA_VOZ), '-c:a', 'libmp3lame', '-b:a', '64k', '-f', 'mp3', 'pipe:1']
    try:
        return subprocess.run(  # noqa: S603 - orden fija; por la entrada solo va sonido
            orden, input=pcm, capture_output=True, timeout=ESPERA_FFMPEG, check=True).stdout
    except (subprocess.SubprocessError, OSError) as e:
        raise VozNoDisponible('ffmpeg') from e


class Voz:
    """`enviar(frase, espera)` pregunta al servicio y devuelve su sonido sin comprimir."""

    def __init__(self, enviar, convertir=a_mp3, turno=ESPERA_TURNO, espera=ESPERA_VOZ):
        self._enviar = enviar
        self._convertir = convertir
        self._turno = turno
        self._espera = espera
        self._una = threading.Semaphore(1)
        self._dichas = OrderedDict()

    def _guardada(self, texto):
        mp3 = self._dichas.get(texto)
        if mp3:
            self._dichas.move_to_end(texto)
        return mp3

    def decir(self, valor):
        """El mp3 de una frase."""
        texto = frase(valor)
        if not self._una.acquire(timeout=self._turno):
            raise VozNoDisponible('ocupada')
        try:
            mp3 = self._guardada(texto)
            if mp3:
                return mp3
            try:
                pcm = self._enviar(texto, self._espera)
            except VozNoDisponible:
                raise
            except Exception as e:
                raise VozNoDisponible(type(e).__name__) from e
            if not pcm:
                raise VozNoDisponible('sin sonido')
            mp3 = self._convertir(pcm)
            self._dichas[texto] = mp3
            if len(self._dichas) > GUARDADAS:
                self._dichas.popitem(last=False)
            return mp3
        finally:
            self._una.release()

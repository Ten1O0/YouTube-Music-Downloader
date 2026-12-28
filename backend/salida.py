"""
Por dónde salen las peticiones a YouTube (plan 34).

YouTube bloquea conexiones enteras («confirm you're not a bot»), y la de casa
lo estuvo desde el 23-12-2026. Con YTDLP_SALIDA puesta, yt-dlp sale por ahí (un
túnel hasta otra máquina) y la conexión propia queda de reserva. Sin ella, todo
sale directo, como siempre.

- Si YouTube bloquea una salida, o no contesta, esa descansa un rato y la misma
  petición se repite por la siguiente: el usuario no lo nota.
- Solo cuando descansan todas se para el servicio entero (pico.py).

Sin Flask. `ejecutar` es subprocess.run para órdenes de yt-dlp.
"""

import logging
import os
import re
import subprocess
import threading
import time

import pico

DIRECTA = ''
# Así empiezan las salidas por un móvil (salida_movil.py)
MOVIL = 'http://movil:'
DESCANSO_BLOQUEO = pico.ENFRIAMIENTO_SEGUNDOS
# Un corte del túnel suele durar segundos: se vuelve a probar enseguida
DESCANSO_CAIDA = 60

_log = logging.getLogger(__name__)

# Lo que escribe yt-dlp si el túnel no está. Solo se mira en sus líneas de error
_CAIDA = re.compile(
    r'proxy|tunnel connection failed|connection (?:refused|reset|aborted)|remote end closed|timed out|'
    r'failed to resolve|name or service not known|temporary failure in name resolution',
    re.IGNORECASE,
)


def _lineas(salida):
    return (salida or '').splitlines() if isinstance(salida, str) else list(salida or [])


def es_caida(salida):
    """¿Falló la conexión con la propia salida, y no YouTube?"""
    return any(linea.lstrip().startswith('ERROR') and _CAIDA.search(linea) for linea in _lineas(salida))


def es_rechazo(salida):
    """¿YouTube dio el vídeo y luego negó su audio? Pasa por un móvil: vale otro intento, leyéndolo otra vez."""
    return any(linea.lstrip().startswith('ERROR') and 'HTTP Error 403' in linea for linea in _lineas(salida))


def con_salida(cmd, por):
    """La orden de yt-dlp, para que salga `por` ahí. La directa la deja igual."""
    if not por:
        return list(cmd)
    i = cmd.index('yt_dlp') + 1
    # Un móvil con la subida lenta tarda más de los 20 s que espera yt-dlp por defecto
    paciencia = ['--socket-timeout', '45'] if por.startswith(MOVIL) else []
    return [*cmd[:i], '--proxy', por, *paciencia, *cmd[i:]]


class Salidas:
    """Las salidas por orden de preferencia, y cuáles están descansando. En memoria."""

    def __init__(self, preferida=DIRECTA, reloj=time.time):
        self._orden = [preferida, DIRECTA] if preferida else [DIRECTA]
        self._reloj = reloj
        self._hasta = dict.fromkeys(self._orden, 0.0)
        self._lock = threading.Lock()

    def candidatas(self, movil=DIRECTA):
        """
        Las que se pueden usar ahora, por orden. Si descansan todas, la que antes vuelve: nunca vacía.
        `movil`: la del móvil que ha pedido la descarga (plan 41), que va la primera.
        """
        with self._lock:
            ahora = self._reloj()
            libres = [s for s in self._orden if self._hasta[s] <= ahora] or [min(self._orden, key=self._hasta.get)]
            return [movil, *libres] if movil else libres

    def quedan(self):
        """¿Hay alguna que no esté descansando? Con una sola salida manda pico.py: siempre que no."""
        with self._lock:
            ahora = self._reloj()
            return len(self._orden) > 1 and any(h <= ahora for h in self._hasta.values())

    def anotar(self, por, salida):
        """Tras un fallo por esa salida: si es culpa suya, descansa. Devuelve si merece la pena probar otra."""
        if pico.es_bloqueo(_lineas(salida)):
            descanso, motivo = DESCANSO_BLOQUEO, 'YouTube la bloquea'
        elif por and es_caida(salida):
            descanso, motivo = DESCANSO_CAIDA, 'no responde'
        elif por.startswith(MOVIL) and es_rechazo(salida):
            descanso, motivo = 0, 'YouTube niega el audio'
        else:
            return False
        if por not in self._hasta:
            # Es la de un móvil: se sigue por las de siempre, y a los demás no les afecta
            _log.warning('La salida por el móvil no ha servido: %s', motivo)
            return True
        with self._lock:
            self._hasta[por] = max(self._hasta[por], self._reloj() + descanso)
        _log.warning('La salida %s descansa %d s: %s', 'del túnel' if por else 'directa', descanso, motivo)
        return True


salidas = Salidas(os.environ.get('YTDLP_SALIDA', '').strip())


def ejecutar_por(cmd, *, movil=DIRECTA, **opciones):
    """(resultado, salida usada) de una orden de yt-dlp, probando otra salida si la primera está bloqueada o caída."""
    for por in salidas.candidatas(movil):
        resultado = subprocess.run(con_salida(cmd, por), **opciones)  # noqa: S603, PLW1510 - lista de argumentos, sin shell; quien llama valida la entrada y mira el código
        if resultado.returncode == 0 or not salidas.anotar(por, resultado.stderr):
            break
    return resultado, por


def ejecutar(cmd, **opciones):
    """subprocess.run para yt-dlp, por la salida que toque."""
    return ejecutar_por(cmd, **opciones)[0]

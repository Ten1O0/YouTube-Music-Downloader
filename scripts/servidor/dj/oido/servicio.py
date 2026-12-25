"""
El oído del DJ: un servicio mínimo que convierte voz en texto con Parakeet TDT
0.6B v3 (NVIDIA, CC-BY-4.0) y sherpa-onnx.

    POST /oir     sonido sin comprimir (s16le, un canal, 16 kHz) -> {"texto": "…", "callado": 1.9}
                  `callado`: segundos desde que empezó la última palabra (null sin palabras)
    GET  /salud   200 cuando el modelo está cargado

Solo lo llama la app, por una red de Docker sin salida a internet. No guarda ni
apunta nada de lo que oye. Las peticiones van de una en una.
"""

import json
import os
import re
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

FRECUENCIA = 16_000
MAX_BYTES = FRECUENCIA * 2 * 21


def callado(duracion, tokens, tiempos):
    """Cuánto hace que empezó la última palabra. Los signos no cuentan: el punto final llega con el ruido de después."""
    ultima = max((tiempos[i] for i, token in enumerate(tokens) if re.search(r'\w', token)), default=None)
    return None if ultima is None else round(max(0.0, duracion - ultima), 2)


def cargar(carpeta, hilos):
    """El reconocedor: función de bytes PCM a (texto, callado)."""
    import numpy as np
    import sherpa_onnx

    modelo = sherpa_onnx.OfflineRecognizer.from_transducer(
        encoder=f'{carpeta}/encoder.int8.onnx', decoder=f'{carpeta}/decoder.int8.onnx',
        joiner=f'{carpeta}/joiner.int8.onnx', tokens=f'{carpeta}/tokens.txt',
        num_threads=hilos, model_type='nemo_transducer')

    def oir(pcm):
        muestras = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
        flujo = modelo.create_stream()
        flujo.accept_waveform(FRECUENCIA, muestras)
        modelo.decode_stream(flujo)
        r = flujo.result
        return r.text.strip(), callado(len(muestras) / FRECUENCIA, r.tokens, r.timestamps)

    oir(bytes(FRECUENCIA * 2))      # la primera vez tarda más: que no le toque a nadie
    return oir


def manejador(oir):
    turno = threading.Lock()

    class Manejador(BaseHTTPRequestHandler):
        timeout = 15

        def _responder(self, codigo, datos):
            cuerpo = json.dumps(datos, ensure_ascii=False).encode()
            self.send_response(codigo)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(cuerpo)))
            self.end_headers()
            self.wfile.write(cuerpo)

        def do_GET(self):
            self._responder(200 if self.path == '/salud' else 404, {})

        def do_POST(self):
            if self.path != '/oir':
                return self._responder(404, {})
            largo = self.headers.get('Content-Length', '')
            if not largo.isdigit() or not 0 < int(largo) <= MAX_BYTES or int(largo) % 2:
                return self._responder(400, {'error': 'audio no válido'})
            pcm = self.rfile.read(int(largo))
            if len(pcm) != int(largo):
                return self._responder(400, {'error': 'audio incompleto'})
            try:
                with turno:
                    texto, silencio = oir(pcm)
            except Exception as e:
                print(f'fallo al oír: {type(e).__name__}', file=sys.stderr, flush=True)
                return self._responder(500, {'error': 'no se pudo oír'})
            return self._responder(200, {'texto': texto, 'callado': silencio})

        def log_message(self, *_):
            """Sin registro de accesos: no hace falta saber cuándo habla nadie."""

    return Manejador


if __name__ == '__main__':
    oido = cargar(os.environ.get('MODELO', '/modelo'), int(os.environ.get('HILOS', '4')))
    print('oído listo', flush=True)
    donde = ('0.0.0.0', int(os.environ.get('PUERTO', '8081')))  # noqa: S104 - en su contenedor, sin puertos publicados
    ThreadingHTTPServer(donde, manejador(oido)).serve_forever()

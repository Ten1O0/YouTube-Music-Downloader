"""
La voz del DJ: un servicio mínimo que lee frases en castellano con Kokoro 82M
(Apache 2.0) y sherpa-onnx. La voz es Dora (ef_dora).

    POST /decir   una frase en UTF-8 -> sonido sin comprimir (s16le, un canal, 24 kHz)
    GET  /salud   200 cuando el modelo está cargado

Solo lo llama la app, por una red de Docker sin salida a internet. No guarda ni
apunta nada de lo que dice. Las frases van de una en una.

sherpa-onnx se queda en la 1.12.40: la 2.0.4 se salta toda palabra que no esté en
su diccionario, y no trae uno español.
"""

import os
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX_BYTES = 1_000


def cargar_voz(carpeta, hilos, voz):
    """El lector: función de una frase a bytes PCM."""
    import numpy as np
    import sherpa_onnx

    kokoro = sherpa_onnx.OfflineTtsKokoroModelConfig(
        model=f'{carpeta}/model.onnx', voices=f'{carpeta}/voices.bin', tokens=f'{carpeta}/tokens.txt',
        data_dir=f'{carpeta}/espeak-ng-data', lexicon=f'{carpeta}/lexicon-zh.txt', lang='es')
    modelo = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(kokoro=kokoro, num_threads=hilos)))

    def decir(frase):
        sonido = modelo.generate(frase, sid=voz, speed=1.0)
        muestras = np.clip(np.asarray(sonido.samples, np.float32), -1, 1)
        return (muestras * 32767).astype(np.int16).tobytes()

    decir('Hola, soy el DJ.')      # la primera vez tarda más: que no le toque a nadie
    return decir


def manejador_voz(decir):
    turno = threading.Lock()

    class Manejador(BaseHTTPRequestHandler):
        timeout = 15

        def _responder(self, codigo, cuerpo=b''):
            self.send_response(codigo)
            self.send_header('Content-Type', 'application/octet-stream')
            self.send_header('Content-Length', str(len(cuerpo)))
            self.end_headers()
            self.wfile.write(cuerpo)

        def do_GET(self):
            self._responder(200 if self.path == '/salud' else 404)

        def do_POST(self):
            if self.path != '/decir':
                return self._responder(404)
            largo = self.headers.get('Content-Length', '')
            if not largo.isdigit() or not 0 < int(largo) <= MAX_BYTES:
                return self._responder(400)
            try:
                frase = self.rfile.read(int(largo)).decode()
            except UnicodeDecodeError:
                return self._responder(400)
            try:
                with turno:
                    pcm = decir(frase)
            except Exception as e:
                print(f'fallo al hablar: {type(e).__name__}', file=sys.stderr, flush=True)
                return self._responder(500)
            return self._responder(200, pcm)

        def log_message(self, *_):
            """Sin registro de accesos: no hace falta saber cuándo habla con nadie."""

    return Manejador


if __name__ == '__main__':
    voz = cargar_voz(os.environ.get('MODELO', '/modelo'), int(os.environ.get('HILOS', '4')), int(os.environ.get('VOZ', '28')))
    print('voz lista', flush=True)
    donde = ('0.0.0.0', int(os.environ.get('PUERTO', '8082')))  # noqa: S104 - en su contenedor, sin puertos publicados
    ThreadingHTTPServer(donde, manejador_voz(voz)).serve_forever()

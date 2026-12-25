"""La voz del DJ (plan 32, fase 4): de la frase al mp3. Kokoro se sustituye; ffmpeg, donde lo hay, es el de verdad."""

import importlib.util
import math
import os
import shutil
import struct
import subprocess
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import pytest

import voz

SERVICIO = os.path.join(os.path.dirname(__file__), '..', '..', 'scripts', 'servidor', 'dj', 'voz', 'servicio.py')


def con(pcm=b'\1\0' * 100, error=None, turno=0.01):
    dichas = []

    def enviar(texto, _espera):
        dichas.append(texto)
        if error:
            raise error
        return pcm
    return voz.Voz(enviar, convertir=lambda p: b'mp3' + p[:2], turno=turno), dichas


def test_la_frase_va_limpia_y_se_dice_una_sola_vez():
    v, dichas = con()
    for _ in range(2):
        assert v.decir(' Me has pedido «rock  de los 90».\nVoy con eso. ') == b'mp3\1\0'
    assert dichas == ['Me has pedido rock de los 90. Voy con eso.']


def test_solo_quedan_en_memoria_las_ultimas():
    v, dichas = con()
    for i in range(voz.GUARDADAS + 1):
        v.decir(f'frase {i}')
    v.decir('frase 1')
    assert len(dichas) == voz.GUARDADAS + 1
    v.decir('frase 0')
    assert len(dichas) == voz.GUARDADAS + 2


@pytest.mark.parametrize('valor', [None, 7, '', ' «» ', '...', 'a' * (voz.MAX_FRASE + 1), ['hola']])
def test_lo_que_no_es_una_frase(valor):
    v, dichas = con()
    with pytest.raises(voz.FraseNoValida):
        v.decir(valor)
    assert dichas == []


def test_si_falla_lo_dice_no_lo_guarda_y_deja_el_turno_libre():
    v, dichas = con(error=OSError('caído'))
    for _ in range(2):
        with pytest.raises(voz.VozNoDisponible, match='OSError'):
            v.decir('hola')
    assert len(dichas) == 2
    with pytest.raises(voz.VozNoDisponible, match='sin sonido'):
        con(pcm=b'')[0].decir('hola')
    v._una.acquire()
    with pytest.raises(voz.VozNoDisponible, match='ocupada'):
        v.decir('hola')


@pytest.mark.skipif(not shutil.which('ffmpeg'), reason='sin ffmpeg')
def test_el_mp3_empieza_sin_silencio_y_a_buen_volumen():
    tono = [int(1500 * math.sin(i * 0.05)) for i in range(voz.FRECUENCIA_VOZ * 2)]
    pcm = b'\0\0' * voz.FRECUENCIA_VOZ + struct.pack(f'<{len(tono)}h', *tono)
    mp3 = voz.a_mp3(pcm)
    vuelta = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'mp3', '-i', 'pipe:0', '-f', 's16le', 'pipe:1'], input=mp3, capture_output=True, check=True).stdout
    muestras = struct.unpack(f'<{len(vuelta) // 2}h', vuelta)
    assert len(mp3) < len(pcm) / 4
    assert len(muestras) / voz.FRECUENCIA_VOZ < 2.3, 'el segundo de silencio de delante se quita'
    assert max(muestras) > 3 * 1500, 'lo flojo sube'


def test_sin_ffmpeg_no_hay_voz():
    with pytest.raises(voz.VozNoDisponible, match='ffmpeg'):
        voz.a_mp3(b'\0\0', ffmpeg='no-existe-este-programa')


@pytest.fixture
def cliente(monkeypatch):
    import server
    monkeypatch.setattr(server, 'voz_dj', con()[0])
    return server.app.test_client()


def test_la_ruta(cliente):
    r = cliente.post('/api/dj/voz', json={'texto': 'Tus noches.'})
    assert (r.status_code, r.mimetype, r.data) == (200, 'audio/mpeg', b'mp3\1\0')
    assert cliente.post('/api/dj/voz', json={'texto': ''}).status_code == 400
    assert cliente.post('/api/dj/voz', data='x').status_code == 400


def test_sin_servicio_la_ruta_dice_que_no_puede():
    import server
    assert server.DJ_VOZ_URL == ''
    assert server.app.test_client().post('/api/dj/voz', json={'texto': 'Hola.'}).status_code == 503


@pytest.fixture
def servicio():
    spec = importlib.util.spec_from_file_location('servicio_voz', SERVICIO)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)

    def decir(frase):
        if frase == 'rómpete':
            raise RuntimeError('x')
        return frase.encode()
    http = ThreadingHTTPServer(('127.0.0.1', 0), m.manejador_voz(decir))
    threading.Thread(target=http.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{http.server_address[1]}'
    http.shutdown()


def test_el_servicio(servicio):
    def pedir(ruta, cuerpo=None):
        try:
            with urllib.request.urlopen(servicio + ruta, cuerpo, timeout=5) as r:  # noqa: S310 - es local
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            return e.code, b''
    assert pedir('/salud')[0] == 200
    assert pedir('/decir', 'Años y añoranzas'.encode()) == (200, 'Años y añoranzas'.encode())
    assert [pedir(*p)[0] for p in [('/otra',), ('/otra', b'x'), ('/decir', b''), ('/decir', b'\xff\xfe'), ('/decir', b'a' * 2000), ('/decir', 'rómpete'.encode())]] == [404, 404, 400, 400, 400, 500]

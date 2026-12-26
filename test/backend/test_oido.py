"""
El micrófono del DJ (plan 32, fase 3): de la grabación al texto. El modelo se
sustituye; ffmpeg, donde lo hay, es el de verdad.
"""

import base64
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from types import SimpleNamespace

import pytest

import oido

WEBM = b'\x1a\x45\xdf\xa3' + b'\0' * 40
PCM = b'\1\0' * oido.FRECUENCIA
SERVICIO = os.path.join(os.path.dirname(__file__), '..', '..', 'scripts', 'servidor', 'dj', 'oido', 'servicio.py')


def en64(b):
    return base64.b64encode(b).decode()


def con(texto='ponme rock', error=None, pcm=PCM, callado=1.5):
    def enviar(_pcm, _espera):
        if error:
            raise error
        return {'texto': texto, 'callado': callado}
    return oido.Oido(enviar, convertir=lambda _a: pcm, turno=0.01)


def test_de_la_grabacion_al_texto():
    assert con(' Oye DJ,\n pon rock ').oir(en64(WEBM)) == {'texto': 'Oye DJ, pon rock', 'callado': 1.5}


@pytest.mark.parametrize('texto', ['', ' ', '...', None, 7])
def test_si_no_se_entiende_nada_va_vacio(texto):
    assert con(texto).oir(en64(WEBM)) == {'texto': '', 'callado': None}


@pytest.mark.parametrize('callado', [None, 'mucho', True, -1, 900])
def test_un_silencio_raro_no_se_cree(callado):
    assert con(callado=callado).oir(en64(WEBM)) == {'texto': 'ponme rock', 'callado': None}


def test_lo_muy_corto_no_se_manda():
    assert con(error=AssertionError('no debía preguntar'), pcm=b'\0' * 100).oir(en64(WEBM)) == {'texto': '', 'callado': None}


def test_lo_largo_se_corta_por_una_palabra():
    texto = con('palabra ' * 60).oir(en64(WEBM))['texto']
    assert len(texto) <= oido.MAX_TEXTO and texto.endswith('palabra')


@pytest.mark.parametrize('valor', [None, 7, '', 'no es base64 ñ', en64(b'hola, no soy audio'), en64(b'#EXTM3U\nfile:///etc/passwd'),
                                   'A' * (oido.MAX_AUDIO * 2)])
def test_lo_que_no_es_una_grabacion(valor):
    with pytest.raises(oido.AudioNoValido):
        con().oir(valor)


def test_si_el_servicio_falla_lo_dice_y_deja_el_turno_libre():
    o = con(error=OSError('caído'))
    for _ in range(2):
        with pytest.raises(oido.OidoNoDisponible, match='OSError'):
            o.oir(en64(WEBM))
    o._uno.acquire()
    with pytest.raises(oido.OidoNoDisponible, match='ocupado'):
        o.oir(en64(WEBM))


@pytest.mark.skipif(not shutil.which('ffmpeg'), reason='sin ffmpeg')
@pytest.mark.parametrize('salida', [['-c:a', 'libopus', '-f', 'webm'], ['-c:a', 'aac', '-f', 'mp4'], ['-c:a', 'libopus', '-f', 'ogg']])
def test_lee_lo_que_graba_cada_navegador_y_no_deja_rastro(tmp_path, monkeypatch, salida):
    fichero = tmp_path / 'a'
    subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'sine=d=25', *salida, str(fichero)], check=True)
    memoria = tmp_path / 'memoria'
    memoria.mkdir()
    monkeypatch.setattr(oido, '_en_memoria', lambda: str(memoria))
    pcm = oido.a_pcm(fichero.read_bytes())
    assert len(pcm) == oido.MAX_SEGUNDOS * oido.FRECUENCIA * 2      # de 25 s, 20
    with pytest.raises(oido.AudioNoValido):
        oido.a_pcm(WEBM)
    assert list(memoria.iterdir()) == []


# ── La ruta ──

def test_la_ruta(client, srv, monkeypatch, caplog):
    caplog.set_level('DEBUG')
    monkeypatch.setattr(srv, 'oido_dj', con())
    r = client.post('/api/dj/oir', json={'audio': en64(WEBM)})
    assert r.status_code == 200 and r.get_json() == {'texto': 'ponme rock', 'callado': 1.5}
    assert 'ponme rock' not in caplog.text
    for malo in ('', '[]', '{}', '{"audio": 3}'):
        assert client.post('/api/dj/oir', data=malo, content_type='application/json').status_code == 400


def test_sin_oido_configurado_es_503(client, srv, monkeypatch):
    monkeypatch.setattr(srv, 'DJ_OIDO_URL', '')
    monkeypatch.setattr(srv, 'oido_dj', oido.Oido(srv._preguntar_al_oido, convertir=lambda _a: PCM))
    assert client.post('/api/dj/oir', json={'audio': en64(WEBM)}).status_code == 503


# ── El servicio que entiende la voz ──

@pytest.fixture
def servicio():
    spec = importlib.util.spec_from_file_location('servicio_oido', SERVICIO)
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)

    def oir(pcm):
        if pcm == b'\7\7':
            raise RuntimeError('roto')
        return f'{len(pcm)} ñ', 0.5
    s = ThreadingHTTPServer(('127.0.0.1', 0), modulo.manejador(oir))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{s.server_port}', modulo
    s.shutdown()
    s.server_close()


def codigo(url, datos=None):
    try:
        peticion = urllib.request.Request(url, datos)  # noqa: S310 - el servicio de prueba, aquí mismo
        with urllib.request.urlopen(peticion, timeout=5) as r:  # noqa: S310 - ídem
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, None


def test_el_servicio_contesta_y_rechaza_lo_raro(servicio):
    url, modulo = servicio
    assert codigo(f'{url}/salud') == (200, {})
    assert codigo(f'{url}/oir', b'\0\0' * 10) == (200, {'texto': '20 ñ', 'callado': 0.5})
    assert codigo(f'{url}/oir', b'\0\0\0')[0] == 400
    assert codigo(f'{url}/oir', b'\7\7')[0] == 500
    assert codigo(f'{url}/otra', b'\0\0')[0] == 404
    assert modulo.MAX_BYTES >= oido.MAX_SEGUNDOS * oido.FRECUENCIA * 2


def test_el_punto_final_no_es_una_palabra(servicio):
    _, modulo = servicio
    assert modulo.callado(5.0, [' pon', ' rock', '.'], [0.4, 0.9, 4.6]) == 4.1
    assert modulo.callado(5.0, ['.', '…'], [1.0, 2.0]) is None
    assert modulo.callado(5.0, [], []) is None


def test_el_motor_dice_el_texto_y_cuando_acabo_sin_contar_nada_en_el_registro(servicio, monkeypatch, capsys):
    _, modulo = servicio
    pedido = {}

    class Muestras:         # lo justo de numpy, que aquí no está instalado
        def __init__(self, n): self.n = n
        def __len__(self): return self.n
        def astype(self, _tipo): return self
        def __truediv__(self, _tope): return self

    class Sesion:
        def run(self, muestras, **opciones):
            pedido.update(opciones, n=len(muestras))
            palabras = [SimpleNamespace(text='Pon', t0_ms=200, t1_ms=400), SimpleNamespace(text='tranquilo.', t0_ms=600, t1_ms=1350)]
            return SimpleNamespace(text=' Pon tranquilo. ', words=palabras)

    motor = SimpleNamespace(
        set_log_callback=lambda f: pedido.update(registro=f),
        Model=lambda ruta, backend: SimpleNamespace(session=lambda n_threads: Sesion()))
    monkeypatch.setitem(sys.modules, 'transcribe_cpp', motor)
    monkeypatch.setitem(sys.modules, 'numpy', SimpleNamespace(int16=2, float32=4, frombuffer=lambda b, ancho: Muestras(len(b) // ancho)))
    oir = modulo.cargar('modelo.gguf', 2, 'es')
    assert oir(b'\0\0' * modulo.FRECUENCIA * 3) == ('Pon tranquilo.', 1.8)      # la última sílaba, no la palabra entera
    assert (pedido['language'], pedido['timestamps'], pedido['n']) == ('es', 'word', modulo.FRECUENCIA * 3)
    pedido['registro'](1, 'lo que sea')
    pedido['registro'](3, 'sin memoria')
    assert capsys.readouterr().err == 'motor: sin memoria\n'

"""La salida por el móvil (plan 41): solo YouTube, solo para quien la pidió, y sin que nadie más pueda entrar."""

import asyncio
import base64
import concurrent.futures
import socket
import struct
import threading

import pytest

websockets = pytest.importorskip('websockets')
from websockets.asyncio.client import connect  # noqa: E402

import salida_movil as sm  # noqa: E402
from salida import Salidas  # noqa: E402

CAB = struct.Struct('!BI')


def _puerto():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


@pytest.fixture()
def salidas():
    s = sm.SalidasMovil()
    s.puerto = _puerto()
    assert s.arrancar(s.puerto, '127.0.0.1')
    return s


class Movil:
    """Un móvil de mentira: contesta a cada conexión con el eco de lo que recibe."""

    def __init__(self, salidas, ficha, al_abrir=None, ruta=sm.RUTA):
        self.pedidos, self.cierre, self.lista = [], None, threading.Event()
        self.al_abrir = al_abrir
        self.url = f'ws://127.0.0.1:{salidas.puerto}{ruta}'
        self.ficha = ficha
        threading.Thread(target=lambda: asyncio.run(self._vivir()), daemon=True).start()
        self.lista.wait(5)

    async def _vivir(self):
        try:
            async with connect(self.url, additional_headers={'Authorization': f'Bearer {self.ficha}'}) as ws:
                self.ws, self.bucle = ws, asyncio.get_running_loop()
                async for m in ws:
                    tipo, n = CAB.unpack_from(m)
                    if n == 0:
                        self.lista.set()
                    elif tipo == sm.ABRIR:
                        self.pedidos.append(m[5:].decode())
                        for r in (self.al_abrir or (lambda n: [CAB.pack(sm.ABIERTA, n)]))(n):
                            await ws.send(r)
                    elif tipo == sm.DATOS:
                        await ws.send(CAB.pack(sm.CREDITO, n) + struct.pack('!I', len(m) - 5))
                        await ws.send(CAB.pack(sm.DATOS, n) + m[5:])
                self.cierre = ws.close_code
        except Exception as e:  # noqa: BLE001 - lo mira el test
            self.cierre = getattr(getattr(e, 'rcvd', None), 'code', repr(e))
        finally:
            self.lista.set()

    def irse(self):
        asyncio.run_coroutine_threadsafe(self.ws.close(), self.bucle).result(5)


def pedir(proxy, destino='www.youtube.com:443', clave=None, orden='CONNECT'):
    """Abre una conexión como haría yt-dlp. Devuelve (código, socket)."""
    credencial, _, sitio = proxy.removeprefix('http://').partition('@')
    host, _, puerto = sitio.partition(':')
    s = socket.create_connection((host, int(puerto)), 5)
    s.settimeout(5)
    autoriza = base64.b64encode((f'movil:{clave}' if clave else credencial).encode()).decode()
    s.sendall(f'{orden} {destino} HTTP/1.1\r\nHost: {destino}\r\nProxy-Authorization: Basic {autoriza}\r\n\r\n'.encode())
    respuesta = b''
    while not respuesta.endswith(b'\r\n\r\n'):
        trozo = s.recv(1)
        if not trozo:
            break
        respuesta += trozo
    return int(respuesta.split(b' ')[1]) if respuesta else 0, s


def test_solo_youtube_por_https():
    for bien in ('www.youtube.com:443', 'youtube.com:443', 'rr3---sn-h5q7kn7l.googlevideo.com:443', 'i.ytimg.com:443', 'youtubei.googleapis.com:443'):
        assert sm.permitido(bien), bien
    for mal in ('youtube.com:80', 'youtube.com', 'malyoutube.com:443', 'youtube.com.malo.es:443', '192.168.1.1:443', 'localhost:443',
                'storage.googleapis.com:443', 'youtube.com:4430', 'youtube.com:443\n', 'a@youtube.com:443', ''):
        assert not sm.permitido(mal), mal


def test_los_datos_van_y_vuelven_enteros_aunque_no_quepan_en_la_ventana(salidas):
    ficha = salidas.nueva_ficha()
    movil = Movil(salidas, ficha)
    codigo, s = pedir(salidas.proxy_de(ficha))
    assert codigo == 200
    assert movil.pedidos == ['www.youtube.com']
    datos = bytes(range(256)) * 12_000   # 3 MB: seis ventanas
    threading.Thread(target=s.sendall, args=(datos,), daemon=True).start()
    vuelto = bytearray()
    while len(vuelto) < len(datos):
        trozo = s.recv(65536)
        assert trozo, 'se ha cortado'
        vuelto += trozo
    assert bytes(vuelto) == datos
    s.close()


def test_una_ficha_vale_una_vez_y_caduca():
    ahora = [1000.0]
    s = sm.SalidasMovil(reloj=lambda: ahora[0])
    assert s.nueva_ficha() is None, 'apagada no da fichas'
    s.activa = True
    f = s.nueva_ficha()
    assert s._gastar(f) and not s._gastar(f)
    f = s.nueva_ficha()
    ahora[0] += sm.CADUCIDAD_FICHA + 1
    assert not s._gastar(f)
    assert not s._gastar('inventada')


def test_sin_ficha_o_con_una_gastada_no_se_entra(salidas):
    ficha = salidas.nueva_ficha()
    primero = Movil(salidas, ficha)
    assert primero.cierre is None
    for mala in (ficha, 'inventada', ''):
        assert Movil(salidas, mala).cierre == 4401
    assert Movil(salidas, salidas.nueva_ficha(), ruta='/otra').cierre == 4401
    assert salidas.proxy_de(ficha), 'el primero sigue conectado'
    assert salidas.proxy_de('inventada') == '' == salidas.proxy_de(None) == salidas.proxy_de({'a': 1})


def test_la_puerta_no_se_abre_sin_su_clave_ni_a_otro_sitio(salidas):
    ficha = salidas.nueva_ficha()
    movil = Movil(salidas, ficha)
    proxy = salidas.proxy_de(ficha)
    assert ficha not in proxy, 'la ficha no se enseña a yt-dlp'
    assert pedir(proxy, clave='otra')[0] == 407
    assert pedir(proxy, clave=ficha)[0] == 407
    assert pedir(proxy, destino='github.com:443')[0] == 403
    assert pedir(proxy, destino='192.168.1.102:443')[0] == 403
    assert pedir(proxy, destino='www.youtube.com:443', orden='GET')[0] == 403
    assert movil.pedidos == []


def test_cada_descarga_sale_por_el_movil_que_la_pidio(salidas):
    a, b = salidas.nueva_ficha(), salidas.nueva_ficha()
    ma, mb = Movil(salidas, a), Movil(salidas, b)
    assert pedir(salidas.proxy_de(b))[0] == 200
    assert (ma.pedidos, mb.pedidos) == ([], ['www.youtube.com'])


def test_un_movil_que_no_puede_o_se_va_no_deja_nada_colgado(salidas):
    ficha = salidas.nueva_ficha()
    movil = Movil(salidas, ficha, al_abrir=lambda n: [CAB.pack(sm.CERRAR, n)])
    assert pedir(salidas.proxy_de(ficha))[0] == 502
    movil.al_abrir = None
    codigo, s = pedir(salidas.proxy_de(ficha))
    assert codigo == 200
    movil.irse()
    assert s.recv(10) == b''
    assert salidas.proxy_de(ficha) == ''


def test_un_movil_que_manda_de_mas_o_sin_sentido_se_corta(salidas):
    de_mas = [CAB.pack(sm.DATOS, 1) + b'x' * 60_000] * 12
    for respuesta in (lambda n: [CAB.pack(sm.ABIERTA, n), *de_mas], lambda n: [CAB.pack(99, n)], lambda n: [b'x']):
        ficha = salidas.nueva_ficha()
        movil = Movil(salidas, ficha, al_abrir=respuesta)
        codigo, s = pedir(salidas.proxy_de(ficha))
        if codigo == 200:
            # Nadie lee de este lado: lo que mande de más se acumularía aquí
            enlace = next(iter(salidas._enlaces.values()), None)
            assert enlace is None or all(c.sin_gastar <= sm.VENTANA for c in enlace.conexiones.values())
        s.close()
        if respuesta(1)[-1][:1] in (b'x', b'\x63'):
            assert movil.cierre == 4400


def test_el_movil_va_primero_y_si_falla_no_castiga_a_las_demas():
    s = Salidas('http://vps:3128')
    m = 'http://movil:x@127.0.0.1:1'
    assert s.candidatas(m) == [m, 'http://vps:3128', '']
    assert s.anotar(m, ['ERROR: Unable to connect to proxy']) is True
    assert s.anotar(m, ["ERROR: Sign in to confirm you're not a bot"]) is True
    assert s.anotar(m, ['ERROR: Video unavailable']) is False
    assert s.candidatas() == ['http://vps:3128', '']


# ========================================
# En el servidor
# ========================================

POR_MOVIL = 'http://movil:clave@127.0.0.1:4444'


@pytest.fixture()
def api(client, srv, monkeypatch, tmp_path):
    """Una app con un móvil conectado con la ficha «buena». `api.pedidas`: por dónde ha salido cada orden."""
    import json
    import subprocess

    import pico

    pedidas = []

    def yt(cmd, **_):
        por = cmd[cmd.index('--proxy') + 1] if '--proxy' in cmd else ''
        pedidas.append(por)
        return subprocess.CompletedProcess(cmd, 0, json.dumps({'id': 'aaaaaaaaaaa', 'title': 'Una'}), '')

    def lanzar(cmd, carpeta, _id):
        with open(f'{carpeta}/Una.m4a', 'wb') as f:
            f.write(b'x')
        return yt(cmd), []

    monkeypatch.setattr(srv, 'TEMP_DIR', str(tmp_path))
    monkeypatch.setattr(srv, 'pico', pico.Pico())
    monkeypatch.setattr(srv.salida_mod, 'salidas', Salidas('http://vps:3128'))
    monkeypatch.setattr(srv.time, 'sleep', lambda *_: None)
    monkeypatch.setattr(srv, 'medir_sonoridad', lambda *_: None)
    monkeypatch.setattr(srv, '_lanzar_descarga', lanzar)
    monkeypatch.setattr(srv.subprocess, 'run', yt)

    def al_momento(f, *a, **k):
        hecho = concurrent.futures.Future()
        hecho.set_result(f(*a, **k))
        return hecho

    monkeypatch.setattr(srv.executor, 'submit', al_momento)
    monkeypatch.setattr(srv.salidas_movil, 'proxy_de', lambda f: POR_MOVIL if f == 'buena' else '')
    client.pedidas = pedidas
    return client


VIDEO = 'https://www.youtube.com/watch?v=aaaaaaaaaaa'


def test_con_ficha_la_descarga_sale_por_el_movil_y_sin_ella_por_donde_siempre(api):
    assert api.post('/api/start-download', json={'url': VIDEO, 'salida': 'buena'}).status_code == 200
    assert api.pedidas == [POR_MOVIL, POR_MOVIL], 'la ficha del vídeo y el audio, por la misma conexión'
    api.pedidas.clear()
    for otra in ({}, {'salida': 'mala'}, {'salida': 5}):
        assert api.post('/api/start-download', json={'url': VIDEO, **otra}).status_code == 200
    assert set(api.pedidas) == {'http://vps:3128'}


def test_con_youtube_parado_se_puede_seguir_por_el_movil(api, srv):
    srv.pico.bloqueo()
    assert api.post('/api/start-download', json={'url': VIDEO}).status_code == 503
    assert api.post('/api/start-download', json={'url': VIDEO, 'salida': 'buena'}).status_code == 200


def test_un_lote_tambien_sale_por_el_movil(api):
    r = api.post('/api/lotes', json={'canciones': [{'url': VIDEO, 'title': 'Una'}], 'formato': 'm4a', 'salida': 'buena'})
    assert r.status_code == 200
    assert api.pedidas and set(api.pedidas) == {POR_MOVIL}
    assert 'buena' not in r.get_data(as_text=True), 'la ficha no se devuelve'


def test_sin_puerto_no_hay_fichas(client):
    r = client.post('/api/salida/ficha')
    assert (r.status_code, r.get_json()['code']) == (503, 'salida_no')


def test_la_app_sabe_si_esta_encendida(client, monkeypatch):
    import server
    assert client.get('/api/salida').get_json() == {'activa': False}
    monkeypatch.setattr(server.salidas_movil, 'activa', True)
    assert client.get('/api/salida').get_json() == {'activa': True}

"""Por dónde salen las peticiones a YouTube (plan 34): el túnel primero y la conexión propia de reserva."""
import json
import subprocess

import pico
import pytest
import salida

TUNEL = 'http://salida:8888'
BOT = 'ERROR: [youtube] aaaaaaaaaaa: Sign in to confirm you’re not a bot. Use --cookies for the authentication.'
CAIDO = ("ERROR: [youtube] aaaaaaaaaaa: Unable to download API page: ('Unable to connect to proxy', "
         "NewConnectionError('Connection refused'))")
CMD = ['python', '-m', 'yt_dlp', '--dump-json', 'x']
VIDEO = 'https://www.youtube.com/watch?v=aaaaaaaaaaa'


class Reloj:
    t = 1000.0

    def __call__(self):
        return self.t


@pytest.fixture
def reloj():
    return Reloj()


@pytest.fixture
def dos(monkeypatch, reloj):
    s = salida.Salidas(TUNEL, reloj=reloj)
    monkeypatch.setattr(salida, 'salidas', s)
    return s


class Youtube:
    """subprocess.run de mentira: contesta según la salida por la que llegue la orden."""

    def __init__(self, tunel='', directa='', stdout='{}'):
        self.error = {TUNEL: tunel, '': directa}
        self.stdout = stdout
        self.ordenes = []

    def __call__(self, cmd, **_):
        self.ordenes.append(cmd)
        error = self.error[self.por(cmd)]
        return subprocess.CompletedProcess(cmd, 1 if error else 0, stdout='' if error else self.stdout, stderr=error)

    @staticmethod
    def por(cmd):
        return cmd[cmd.index('--proxy') + 1] if '--proxy' in cmd else ''

    @property
    def usadas(self):
        return [self.por(c) for c in self.ordenes]


def test_sin_tunel_la_orden_no_cambia(monkeypatch):
    monkeypatch.setattr(salida, 'salidas', salida.Salidas())
    yt = Youtube()
    monkeypatch.setattr(subprocess, 'run', yt)
    salida.ejecutar(CMD)
    assert yt.ordenes == [CMD]


def test_la_orden_lleva_el_tunel_tambien_con_nice_delante():
    assert salida.con_salida(['nice', '-n', '10', *CMD], TUNEL)[:8] == ['nice', '-n', '10', 'python', '-m', 'yt_dlp', '--proxy', TUNEL]


def test_primero_el_tunel_y_solo_el_tunel_si_va_bien(dos, monkeypatch):
    yt = Youtube()
    monkeypatch.setattr(subprocess, 'run', yt)
    assert salida.ejecutar_por(CMD)[1] == TUNEL
    assert yt.usadas == [TUNEL]


@pytest.mark.parametrize(('fallo', 'descanso'), [(BOT, salida.DESCANSO_BLOQUEO), (CAIDO, salida.DESCANSO_CAIDA)])
def test_si_el_tunel_falla_sale_por_casa_y_vuelve_al_rato(dos, reloj, monkeypatch, fallo, descanso):
    yt = Youtube(tunel=fallo)
    monkeypatch.setattr(subprocess, 'run', yt)
    resultado, por = salida.ejecutar_por(CMD)
    assert (resultado.returncode, por) == (0, '')
    salida.ejecutar(CMD)
    assert yt.usadas == [TUNEL, '', '']      # mientras descansa, ni se intenta
    reloj.t += descanso
    assert dos.candidatas() == [TUNEL, '']


def test_un_fallo_del_video_no_cambia_de_salida(dos, monkeypatch):
    yt = Youtube(tunel='ERROR: [youtube] aaaaaaaaaaa: Video unavailable')
    monkeypatch.setattr(subprocess, 'run', yt)
    assert salida.ejecutar(CMD).returncode == 1
    assert yt.usadas == [TUNEL]


def test_un_titulo_que_dice_proxy_no_es_una_caida():
    assert not salida.es_caida('[download] Destination: The Proxy - Connection refused.m4a')
    assert salida.es_caida(CAIDO)


def test_con_las_dos_bloqueadas_prueba_solo_la_que_antes_vuelve(dos, reloj):
    dos.anotar(TUNEL, BOT)
    reloj.t += 5
    dos.anotar('', BOT)
    assert not dos.quedan()
    assert dos.candidatas() == [TUNEL]


# ========================================
# En el servidor
# ========================================

@pytest.fixture
def limpio(srv, monkeypatch):
    monkeypatch.setattr(srv, 'pico', pico.Pico())


def test_el_servicio_solo_para_si_estan_bloqueadas_las_dos(client, srv, dos, limpio, monkeypatch):
    monkeypatch.setattr(srv.subprocess, 'run', Youtube(tunel=BOT, stdout=json.dumps({'id': 'aaaaaaaaaaa', 'title': 'Una'})))
    assert client.post('/api/search', json={'query': 'algo'}).status_code == 200
    assert not srv.pico.bloqueado()
    monkeypatch.setattr(srv.subprocess, 'run', Youtube(tunel=BOT, directa=BOT))
    assert client.post('/api/search', json={'query': 'algo'}).status_code == 503
    assert srv.pico.bloqueado()


class Descargas:
    """_lanzar_descarga de mentira: falla por las salidas indicadas y, si no, deja el audio."""

    def __init__(self, falla_por=()):
        self.falla_por = falla_por
        self.ordenes = []

    def __call__(self, cmd, carpeta, _id):
        self.ordenes.append(cmd)
        mal = Youtube.por(cmd) in self.falla_por
        if not mal:
            with open(f'{carpeta}/Una.m4a', 'wb') as f:
                f.write(b'x')
        return subprocess.CompletedProcess(cmd, int(mal)), [BOT] if mal else []


@pytest.fixture
def descargar(srv, limpio, dos, monkeypatch, tmp_path):
    monkeypatch.setattr(srv, 'TEMP_DIR', str(tmp_path))
    monkeypatch.setattr(srv.time, 'sleep', lambda *_: None)
    monkeypatch.setattr(srv, 'medir_sonoridad', lambda *_: None)

    def lanzar(yt, descargas):
        monkeypatch.setattr(srv.subprocess, 'run', yt)
        monkeypatch.setattr(srv, '_lanzar_descarga', descargas)
        id_ = 'c' * 32
        (tmp_path / id_).mkdir()
        srv.register_download(id_, 1)
        por = srv.prefetch_video_metadata(VIDEO, id_)
        srv.run_download_task(id_, 'video', VIDEO, 1, leida_por=por)
        return srv.download_progress.pop(id_)

    return lanzar


FICHA = json.dumps({'id': 'aaaaaaaaaaa', 'title': 'Una'})


def test_la_descarga_aprovecha_la_ficha_y_no_vuelve_a_leer_el_video(srv, descargar):
    descargas = Descargas()
    estado = descargar(Youtube(stdout=FICHA), descargas)
    assert (estado['status'], estado['title']) == ('complete', 'Una')
    [orden] = descargas.ordenes
    assert orden[-2:] == ['--load-info-json', srv.FICHA_VIDEO]
    assert VIDEO not in orden
    assert '--proxy' in orden


def test_si_bloquean_a_media_descarga_sigue_por_casa_leyendo_el_video_otra_vez(srv, descargar):
    """La ficha se leyó por el túnel, y sus direcciones de audio no valen desde otra conexión."""
    descargas = Descargas(falla_por=[TUNEL])
    assert descargar(Youtube(stdout=FICHA), descargas)['status'] == 'complete'
    assert [Youtube.por(o) for o in descargas.ordenes] == [TUNEL, '']
    assert descargas.ordenes[1][-1] == VIDEO
    assert not srv.pico.bloqueado()


def test_sin_ficha_se_descarga_de_la_direccion(descargar):
    descargas = Descargas()
    assert descargar(Youtube(tunel='ERROR: raro'), descargas)['status'] == 'complete'
    assert descargas.ordenes[0][-1] == VIDEO


def test_con_las_dos_bloqueadas_la_descarga_lo_dice_y_se_para(srv, descargar):
    estado = descargar(Youtube(stdout=FICHA), Descargas(falla_por=[TUNEL, '']))
    assert (estado['status'], estado['code']) == ('error', 'error_youtube_limit')
    assert srv.pico.bloqueado()

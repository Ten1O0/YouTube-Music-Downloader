"""La comprobación diaria de yt-dlp (scripts/servidor/ytdlp), con un yt-dlp y un pip de mentira.

Importa que distinga un bloqueo de YouTube de una versión rota: con lo primero no hay que tocar nada y hay que avisar.
"""
import os
import socket
import subprocess
import sys
import threading
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[2]
GUION = RAIZ / 'scripts/servidor/ytdlp/ytdlp-update.sh'

# «python» de mentira: pip crea la candidata, yt_dlp contesta lo que diga RESPUESTAS y lo demás va al Python de verdad
PYTHON = f"""#!{sys.executable}
import os, sys
a = sys.argv[1:]
if a[:2] == ['-m', 'pip']:
    destino = a[a.index('--target') + 1]
    for nombre, version in (('yt_dlp', os.environ['CANDIDATA']), ('yt_dlp_ejs', '0.9.0')):
        d = os.path.join(destino, f'{{nombre}}-{{version}}.dist-info')
        os.makedirs(d)
        with open(os.path.join(d, 'METADATA'), 'w') as f:
            f.write(f"Metadata-Version: 2.1\\nName: {{nombre.replace('_', '-')}}\\nVersion: {{version}}\\n")
    sys.exit()
if a[:2] == ['-m', 'yt_dlp']:
    cual = os.path.basename(os.environ['PYTHONPATH'])
    with open(os.environ['REGISTRO'], 'a') as f:
        f.write(cual + ' ' + a[-1][-11:] + (' tunel' if '--proxy' in a else '') + '\\n')
    with open(os.environ['REGISTRO']) as f:
        turno = sum(linea.startswith(cual + ' ') for linea in f) - 1
    que = os.environ['RESPUESTAS_' + cual.upper()].split()[turno]
    if que == 'bien':
        print('AUDIO 251')
        sys.exit()
    print({{'bot': 'ERROR: [youtube] x: Sign in to confirm you\\u2019re not a bot. Use --cookies',
            'edad': 'ERROR: [youtube] x: Sign in to confirm your age.',
            'roto': 'ERROR: [youtube] x: Requested format is not available',
            'nada': ''}}[que], file=sys.stderr)
    sys.exit(0 if que == 'nada' else 1)
os.execv(sys.executable, [sys.executable] + a)
"""


@pytest.fixture
def diario(tmp_path):
    bin_ = tmp_path / 'bin'
    bin_.mkdir()
    for nombre, texto in (('python', PYTHON), ('timeout', '#!/bin/sh\nshift\nexec "$@"\n')):
        (bin_ / nombre).write_text(texto, encoding='utf-8')
        (bin_ / nombre).chmod(0o755)
    base = tmp_path / 'ytdlp'

    def instalada(version):
        d = base / 'current' / f'yt_dlp-{version}.dist-info'
        d.mkdir(parents=True)
        (d / 'METADATA').write_text(f'Metadata-Version: 2.1\nName: yt-dlp\nVersion: {version}\n', encoding='utf-8')

    def lanzar(candidata='2.0', new='', current='', dia='358', tunel=''):
        registro = tmp_path / 'registro'
        registro.write_text('', encoding='utf-8')
        r = subprocess.run(
            ['bash', str(GUION)], capture_output=True, text=True, encoding='utf-8', check=False,
            env={**os.environ, 'PATH': f"{bin_}:{os.environ['PATH']}", 'BASE': str(base), 'PAUSA': '0', 'DIA': dia, 'SALIDA': tunel,
                 'CANDIDATA': candidata, 'REGISTRO': str(registro), 'PYTHONIOENCODING': 'utf-8',
                 'RESPUESTAS_NEW': new, 'RESPUESTAS_CURRENT': current})
        r.pedidos = registro.read_text(encoding='utf-8').split('\n')[:-1]
        return r

    lanzar.instalada = instalada
    lanzar.base = base
    lanzar.en_uso = lambda: [p.name for p in (base / 'current').glob('yt_dlp-*')]
    return lanzar


def test_al_dia_y_funciona_con_dos_videos_distintos(diario):
    diario.instalada('1.0')
    r = diario(candidata='1.0', current='bien bien')
    assert r.returncode == 0, r.stdout + r.stderr
    assert 'funciona' in r.stdout
    assert len(set(r.pedidos)) == 2


def test_un_video_que_se_lee_no_tapa_el_bloqueo(diario):
    """Lo que pasó en diciembre de 2026: el de siempre se leía y los demás no."""
    diario.instalada('1.0')
    r = diario(candidata='1.0', current='bien bot bot')
    assert r.returncode == 2
    assert 'BLOQUEO' in r.stdout
    assert (diario.base / 'bloqueado').exists()


def test_con_bloqueo_no_se_cambia_de_version_ni_se_insiste(diario):
    diario.instalada('1.0')
    r = diario(new='bot bot')
    assert r.returncode == 2
    assert diario.en_uso() == ['yt_dlp-1.0.dist-info']
    assert len(r.pedidos) == 2


def test_avisa_una_vez_cuando_se_levanta_el_bloqueo(diario):
    diario.instalada('1.0')
    assert diario(candidata='1.0', current='bot bot').returncode == 2
    assert 'RECUPERADO' in diario(candidata='1.0', current='bien bien').stdout
    assert 'RECUPERADO' not in diario(candidata='1.0', current='bien bien').stdout


def test_la_candidata_que_funciona_se_pone_en_servicio(diario):
    diario.instalada('1.0')
    r = diario(new='bien roto bien')
    assert r.returncode == 0, r.stdout + r.stderr
    assert 'ACTUALIZADO' in r.stdout
    assert diario.en_uso() == ['yt_dlp-2.0.dist-info']
    assert (diario.base / 'previous').is_dir()


@pytest.mark.parametrize('fallo', ['roto', 'edad', 'nada'])
def test_la_candidata_rota_se_descarta_y_no_se_toma_por_bloqueo(diario, fallo):
    diario.instalada('1.0')
    r = diario(new=f'{fallo} {fallo}', current='bien bien')
    assert r.returncode == 1
    assert 'sigue funcionando' in r.stdout
    assert diario.en_uso() == ['yt_dlp-1.0.dist-info']
    assert not (diario.base / 'bloqueado').exists()


def test_cada_dia_prueba_videos_distintos(diario):
    diario.instalada('1.0')
    hoy = diario(candidata='1.0', current='bien bien', dia='008').pedidos
    manana = diario(candidata='1.0', current='bien bien', dia='009').pedidos
    assert not set(hoy) & set(manana)


@pytest.fixture
def proxy():
    """Un proxy de mentira que contesta a quien le saluda."""
    oyente = socket.create_server(('127.0.0.1', 0))

    def atender():
        while True:
            try:
                c, _ = oyente.accept()
            except OSError:
                return
            with c:
                c.recv(100)
                c.sendall(b'HTTP/1.0 403 Filtered\r\n\r\n')

    threading.Thread(target=atender, daemon=True).start()
    yield f'http://127.0.0.1:{oyente.getsockname()[1]}'
    oyente.close()


def test_prueba_por_el_tunel_que_es_por_donde_descarga_la_app(diario, proxy):
    diario.instalada('1.0')
    r = diario(candidata='1.0', current='bien bien', tunel=proxy)
    assert r.returncode == 0, r.stdout + r.stderr
    assert all(p.endswith(' tunel') for p in r.pedidos)


def test_con_el_tunel_caido_prueba_por_casa_y_avisa(diario):
    with socket.create_server(('127.0.0.1', 0)) as s:
        libre = s.getsockname()[1]
    diario.instalada('1.0')
    r = diario(new='bien bien', tunel=f'http://127.0.0.1:{libre}')
    assert r.returncode == 3, r.stdout + r.stderr
    assert 'TUNEL' in r.stdout
    assert not any(p.endswith(' tunel') for p in r.pedidos)
    assert diario.en_uso() == ['yt_dlp-2.0.dist-info']

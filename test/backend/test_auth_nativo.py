"""
Inicio de sesión desde la APK: el enlace de vuelta nunca lleva la sesión, y solo
la recoge la app que la pidió.
"""

import re
from types import SimpleNamespace

import pytest

SECRETO = 'secreto-de-la-app-para-las-pruebas'


@pytest.fixture
def google(srv, db, monkeypatch):
    """Google de mentira: la credencial es el nonce que se firma."""
    monkeypatch.setattr(srv, 'db', db)
    monkeypatch.setattr(srv, 'GOOGLE_AUTH_AVAILABLE', True)

    def verificar(credencial, *_, **__):
        if credencial == 'falsa':
            raise ValueError
        datos = {'email': 'ana@example.com', 'name': '</script><b>Ana', 'picture': ''}
        return datos if credencial == 'sin-nonce' else {**datos, 'nonce': credencial}

    # google-auth no está en las dependencias de pruebas, así que puede no existir
    monkeypatch.setattr(srv, 'id_token', SimpleNamespace(verify_oauth2_token=verificar), raising=False)
    monkeypatch.setattr(srv, 'google_requests', SimpleNamespace(Request=object), raising=False)
    srv._codigos_nativos.clear()
    yield
    srv._codigos_nativos.clear()


def volver_de_google(client, credencial, cookie='abc', formulario='abc'):
    if cookie is not None:
        client.set_cookie('g_csrf_token', cookie)
    datos = {'credential': credencial}
    if formulario is not None:
        datos['g_csrf_token'] = formulario
    return client.post('/auth/native/callback', data=datos)


def pedir_codigo(client, srv, secreto=SECRETO):
    pagina = volver_de_google(client, srv.reto_de(secreto))
    assert pagina.status_code == 200
    return re.search(r'ytdlauth://auth\?codigo=([\w-]+)"', pagina.text)[1]


def canjear(client, codigo, secreto=SECRETO):
    return client.post('/api/auth/native/canjear', json={'codigo': codigo, 'secreto': secreto})


def test_reto_igual_que_el_de_la_app(srv):
    # Vector del RFC 7636; el mismo se comprueba en test_auth_nativo.mjs
    assert srv.reto_de('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk') == 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'


def test_la_pagina_lleva_el_reto_como_nonce(client, srv):
    reto = srv.reto_de(SECRETO)
    pagina = client.get(f'/auth/native?reto={reto}')
    assert pagina.status_code == 200
    assert f'data-nonce="{reto}"' in pagina.text


@pytest.mark.parametrize('reto', ['', 'corto', 'a' * 44, '"><script>alert(1)</script>', 'a' * 42 + '%0A'])
def test_sin_reto_valido_pide_actualizar(client, reto):
    pagina = client.get(f'/auth/native?reto={reto}')
    assert pagina.status_code == 400
    assert 'Actualiza la app' in pagina.text
    assert '/download' in pagina.text
    assert 'alert(1)' not in pagina.text


def test_recorrido_completo(client, srv, google):
    r = canjear(client, pedir_codigo(client, srv))
    assert r.status_code == 200
    assert r.headers['Cache-Control'] == 'no-store'
    assert r.json['user']['email'] == 'ana@example.com'
    yo = client.get('/api/auth/me', headers={'Authorization': f"Bearer {r.json['token']}"})
    assert yo.json['user']['email'] == 'ana@example.com'


def test_el_enlace_no_lleva_la_sesion_ni_datos(client, srv, google):
    pagina = volver_de_google(client, srv.reto_de(SECRETO)).text
    assert 'token=' not in pagina
    assert 'eyJ' not in pagina
    assert 'ana@example.com' not in pagina
    assert '<b>Ana' not in pagina


def test_el_codigo_sirve_una_vez(client, srv, google):
    codigo = pedir_codigo(client, srv)
    assert canjear(client, codigo).status_code == 200
    assert canjear(client, codigo).status_code == 401


def test_con_el_secreto_de_otro_no_entra_y_se_gasta(client, srv, google):
    codigo = pedir_codigo(client, srv)
    assert canjear(client, codigo, 'otro').status_code == 401
    assert canjear(client, codigo).status_code == 401


def test_el_codigo_caduca(client, srv, google, monkeypatch):
    codigo = pedir_codigo(client, srv)
    ahora = srv.time.time()
    monkeypatch.setattr(srv.time, 'time', lambda: ahora + srv.CODIGO_NATIVO_VIDA + 1)
    assert canjear(client, codigo).status_code == 401


def test_los_codigos_caducados_no_se_acumulan(client, srv, google, monkeypatch):
    pedir_codigo(client, srv)
    ahora = srv.time.time()
    monkeypatch.setattr(srv.time, 'time', lambda: ahora + srv.CODIGO_NATIVO_VIDA + 1)
    pedir_codigo(client, srv)
    assert len(srv._codigos_nativos) == 1


@pytest.mark.parametrize('cookie,formulario', [
    (None, 'abc'), ('abc', None), (None, None), ('abc', 'otro'), ('', ''), ('abc', 'ñ'),
])
def test_sin_g_csrf_token_igual_se_rechaza(client, srv, google, cookie, formulario):
    r = volver_de_google(client, srv.reto_de(SECRETO), cookie, formulario)
    assert r.status_code == 400
    assert 'ytdlauth' not in r.text
    assert not srv._codigos_nativos


@pytest.mark.parametrize('credencial,estado', [('sin-nonce', 400), ('nonce-corto', 400), ('falsa', 401), ('', 400)])
def test_credencial_que_no_vale(client, srv, google, credencial, estado):
    assert volver_de_google(client, credencial).status_code == estado
    assert not srv._codigos_nativos


@pytest.mark.parametrize('cuerpo', [None, [], 'texto', {}, {'codigo': 'x'}, {'codigo': 1, 'secreto': 2}])
def test_canje_mal_formado(client, cuerpo):
    assert client.post('/api/auth/native/canjear', json=cuerpo).status_code == 400


@pytest.mark.parametrize('credencial,estado', [('falsa', 401), ('sin-nonce', 400), ('', 400)])
def test_un_fallo_se_cuenta_en_una_pagina_y_no_en_texto_suelto(client, google, credencial, estado):
    pagina = volver_de_google(client, credencial)
    assert pagina.status_code == estado
    assert 'No se pudo iniciar sesión' in pagina.text
    assert '/disco-tinta.svg' in pagina.text


def test_todas_llevan_el_logo_y_el_amarillo(client, srv, google):
    reto = srv.reto_de(SECRETO)
    for pagina in (client.get('/auth/native'), client.get(f'/auth/native?reto={reto}'), volver_de_google(client, reto)):
        assert '/disco-tinta.svg' in pagina.text
        assert 'background: #FFC421' in pagina.text

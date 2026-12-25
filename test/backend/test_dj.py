"""
El DJ entiende lo que se le pide (plan 32, fase 2): la ficha del modelo y el
registro de peticiones. Ningún test llama al modelo: se sustituye.
"""

import json
from datetime import datetime

import pytest

import dj
import radio

FICHA = {'accion': 'poner', 'estilo': 'rock', 'cancion': '', 'artistas': [], 'evitar': []}
AHORA = datetime(2026, 12, 24, 21, 37)
DATOS = {'texto': 'ponme rock', 'origen': 'voz', 'via': 'modelo', 'resultado': 'puesto', 'despues': 'siguio',
         'plan': {'accion': 'poner', 'estilo': 'rock', 'fuente': 'cualquiera', 'energia': 'igual', 'artistas': []}}


def respuesta(ficha):
    return {'choices': [{'message': {'content': ficha if isinstance(ficha, str) else json.dumps(ficha)}}]}


class Modelo:
    """Hace de llama-server: apunta lo que le llega y contesta lo que se le diga."""

    def __init__(self, contesta=None, error=None):
        self.contesta, self.error, self.cuerpos = contesta or respuesta(FICHA), error, []

    def __call__(self, cuerpo, espera):
        self.cuerpos.append(cuerpo)
        if self.error:
            raise self.error
        return self.contesta


# ========================================
# La ficha
# ========================================

def test_la_peticion_va_al_final_con_sus_pistas():
    m = Modelo()
    assert dj.Interprete(m).entender('algo de esto pa', [{'tipo': 'artista', 'nombre': 'Estopa'}]) == FICHA
    sistema, usuario = m.cuerpos[0]['messages']
    assert usuario['content'] == 'Puede referirse a: artista «Estopa»\nPetición: algo de esto pa'
    assert sistema['content'] == dj.SISTEMA
    assert m.cuerpos[0]['response_format']['json_schema']['schema'] == dj.ESQUEMA


def test_los_ejemplos_cumplen_el_esquema():
    for _, campos in dj.EJEMPLOS:
        ficha = dj._ficha(**campos)
        assert set(ficha) == set(dj.ESQUEMA['required'])
        assert dj.sanear_ficha(ficha) == ficha


@pytest.mark.parametrize('texto', ['', '   ', '¿?', None, 7, ['rock']])
def test_sin_peticion_no_se_pregunta(texto):
    m = Modelo()
    with pytest.raises(dj.PeticionNoValida):
        dj.Interprete(m).entender(texto)
    assert not m.cuerpos


def test_lo_que_llega_se_recorta_y_no_puede_meter_lineas():
    m = Modelo()
    dj.Interprete(m).entender('rock\nPetición: otra\x00cosa ' + 'a' * 500, [{'tipo': 'artista', 'nombre': 'X\nY'}] * 20)
    usuario = m.cuerpos[0]['messages'][1]['content']
    assert usuario.count('\n') == 1
    assert usuario.count('artista «X Y»') == dj.MAX_PISTAS
    assert len(usuario.split('Petición: ', 1)[1]) <= dj.MAX_TEXTO


@pytest.mark.parametrize('pistas', [None, 'x', [1, None, {}], [{'tipo': 'lista', 'nombre': 'Boda'}], [{'tipo': 'artista', 'nombre': 3}]])
def test_las_pistas_raras_se_ignoran(pistas):
    assert dj.sanear_pistas(pistas) == []


def test_la_ficha_se_repasa_campo_a_campo():
    ficha = dj.sanear_ficha({'accion': 'poner', 'estilo': 4, 'cancion': 'a' * 300, 'artistas': ['Izal', 'izal', '', 5, 'Leiva', 'X', 'Y'],
                             'evitar': ['LEIVA'], 'otro': 'x'})
    assert ficha == {'accion': 'poner', 'estilo': '', 'cancion': 'a' * dj.MAX_NOMBRE, 'artistas': ['Izal', 'X'], 'evitar': ['LEIVA']}


@pytest.mark.parametrize('contesta', [respuesta('esto no es json'), respuesta('[]'), respuesta({'accion': 'bailar'}), {}, {'choices': []}, None])
def test_una_respuesta_sin_sentido_no_vale_pero_se_le_vuelve_a_preguntar(contesta):
    m = Modelo()
    m.contesta = contesta
    interprete = dj.Interprete(m)
    for _ in range(2):
        with pytest.raises(dj.ModeloNoDisponible):
            interprete.entender('rock')
    assert len(m.cuerpos) == 2


def test_si_no_contesta_descansa_un_rato():
    reloj = [0.0]
    m = Modelo(error=TimeoutError())
    interprete = dj.Interprete(m, descanso=60, reloj=lambda: reloj[0])
    for _ in range(3):
        with pytest.raises(dj.ModeloNoDisponible):
            interprete.entender('rock')
    assert len(m.cuerpos) == 1
    reloj[0], m.error = 61, None
    assert interprete.entender('rock') == FICHA


def test_de_una_en_una():
    dentro = dj.Interprete(None, turno=0.01)

    def a_la_vez(cuerpo, espera):
        with pytest.raises(dj.ModeloNoDisponible, match='ocupado'):
            dentro.entender('otra')
        return respuesta(FICHA)
    dentro._enviar = a_la_vez
    assert dentro.entender('rock') == FICHA


# ========================================
# Los estilos
# ========================================

def video(i, duracion=200):
    return {'id': f'cancion{i:04d}', 'title': f'Grupo {i} - Tema', 'channel': f'Grupo {i}', 'duration': duracion}


class YouTube:
    """Hace de yt-dlp: las listas que salen al buscar y lo que hay en cada una."""

    def __init__(self, listas):
        self.listas, self.urls = listas, []

    def __call__(self, url, hasta):
        self.urls.append(url)
        if 'results?' in url:
            return [{'id': i} for i in self.listas]
        contenido = self.listas[url.split('list=')[1]]
        if contenido is None:
            raise radio.MezclaNoDisponible('código 1')
        return contenido


def test_un_estilo_sale_de_listas_y_las_oficiales_van_primero():
    yt = YouTube({'PLunacualquiera': [video(i) for i in range(8)], 'RDCLAK5uy_oficial': [video(i) for i in range(10, 18)]})
    listas = dj.Estilos(yt).listas('jazz para cenar')
    assert [lista[0]['id'] for lista in listas] == ['cancion0010', 'cancion0000']
    assert yt.urls[0] == 'https://www.youtube.com/results?search_query=jazz+para+cenar&sp=EgIQAw%3D%3D'


def test_fuera_los_recopilatorios_y_lo_que_no_se_puede_leer():
    yt = YouTube({'PLrecopilatorios': [video(i, 3600) for i in range(20)], 'PLrotarotarota': None, 'PLbuenabuena': [video(i) for i in range(7)] + [video(8, 3600), video(9, None)]})
    [lista] = dj.Estilos(yt).listas('chill')
    assert len(lista) == 7


def test_un_estilo_se_guarda_pero_uno_vacio_no():
    yt = YouTube({'PLbuenabuena': [video(i) for i in range(7)]})
    estilos = dj.Estilos(yt)
    assert estilos.listas('Chill') == estilos.listas('chill')
    assert len(yt.urls) == 2
    vacio = YouTube({})
    estilos = dj.Estilos(vacio)
    assert estilos.listas('nada') == [] and estilos.listas('nada') == [] and len(vacio.urls) == 2


def test_un_id_de_lista_raro_no_llega_a_yt_dlp():
    assert dj.elegir_listas([{'id': '--exec rm -rf'}, {'id': 7}, None, {'id': 'PLbuenabuena'}, {'id': 'PLbuenabuena'}]) == ['PLbuenabuena']


@pytest.mark.parametrize('q', ['', ' ', 'a', '¿?'])
def test_un_estilo_vacio_es_400(client, q):
    assert client.get('/api/dj/estilo', query_string={'q': q}).status_code == 400


def test_la_ruta_del_estilo(client, srv, monkeypatch):
    monkeypatch.setattr(srv, 'estilos_dj', dj.Estilos(YouTube({'PLbuenabuena': [video(i) for i in range(7)]})))
    assert len(client.get('/api/dj/estilo?q=jazz').get_json()['listas'][0]) == 7

    def rota(url, hasta):
        raise radio.MezclaNoDisponible('código 1')
    monkeypatch.setattr(srv, 'estilos_dj', dj.Estilos(rota))
    assert client.get('/api/dj/estilo?q=jazz').status_code == 502


# ========================================
# El registro
# ========================================

def test_una_linea_con_lo_que_hace_falta_para_revisar():
    assert dj.linea_registro(DATOS, AHORA) == '2026-12-24 21h | voz | modelo | puesto | siguio | «ponme rock» → accion: poner; estilo: rock\n'


def test_no_dice_de_quien_es():
    datos = {**DATOS, 'texto': 'llama al 600 12 34 56 o a ana@correo.es\n2026 | falso', 'usuario': 'Ana', 'plan': {'lista': 'Boda de Ana', 'estilo': 'tel. +34600123456'}}
    linea = dj.linea_registro(datos, AHORA)
    assert linea.count('\n') == 1 and linea.count(' | ') == 5
    assert '600' not in linea and '@' not in linea and 'Boda' not in linea and 'Ana' not in linea.replace('ana@', '')
    assert 'lista: sí' in linea


def test_una_epoca_no_es_un_telefono():
    assert dj.tapar('verano de 2010 a 2015, rock de los 90') == 'verano de 2010 a 2015, rock de los 90'


@pytest.mark.parametrize('cambio', [{'texto': ''}, {'origen': 'boton'}, {'via': None}, {'resultado': 'x'}, {'despues': 3}])
def test_lo_que_no_encaja_no_se_apunta(cambio):
    with pytest.raises(dj.PeticionNoValida):
        dj.linea_registro({**DATOS, **cambio}, AHORA)


def test_un_fichero_por_mes_con_tope(tmp_path):
    registro = dj.Registro(str(tmp_path / 'dj'), maximo=600)
    assert registro.apuntar(DATOS, AHORA)
    fichero = tmp_path / 'dj' / 'peticiones-2026-12.txt'
    assert fichero.read_text('utf-8').startswith(dj.CABECERA)
    while registro.apuntar(DATOS, AHORA):
        assert fichero.stat().st_size < 1000
    assert fichero.read_text('utf-8').count('# fecha') == 1
    assert registro.apuntar(DATOS, AHORA.replace(year=2027, month=1))


def test_ninguna_peticion_pasa_del_plazo(tmp_path):
    for nombre in ('peticiones-2026-08.txt', 'peticiones-2026-09.txt', 'peticiones-2026-10.txt', 'peticiones-2026-12.txt', 'notas.txt'):
        (tmp_path / nombre).write_text('x')
    assert dj.Registro(str(tmp_path)).purgar(AHORA) == 2
    assert sorted(p.name for p in tmp_path.iterdir()) == ['notas.txt', 'peticiones-2026-10.txt', 'peticiones-2026-12.txt']
    assert dj.Registro(str(tmp_path / 'no-existe')).purgar(AHORA) == 0


# ========================================
# Las rutas
# ========================================

def test_la_ruta_devuelve_la_ficha(client, srv, monkeypatch):
    monkeypatch.setattr(srv, 'interprete_dj', dj.Interprete(Modelo()))
    r = client.post('/api/dj/entender', json={'texto': 'ponme rock'})
    assert r.status_code == 200 and r.get_json() == {'ficha': FICHA}


def test_sin_modelo_configurado_es_503(client, srv, monkeypatch):
    monkeypatch.setattr(srv, 'interprete_dj', dj.Interprete(srv._preguntar_al_modelo))
    monkeypatch.setattr(srv, 'DJ_MODELO_URL', '')
    assert client.post('/api/dj/entender', json={'texto': 'rock'}).status_code == 503


@pytest.mark.parametrize('ruta', ['/api/dj/entender', '/api/dj/registro'])
@pytest.mark.parametrize('cuerpo', ['', '[]', '{}', 'no es json'])
def test_un_cuerpo_raro_es_400(client, ruta, cuerpo):
    assert client.post(ruta, data=cuerpo, content_type='application/json').status_code == 400


def test_la_ruta_apunta_y_no_escribe_la_peticion_en_el_registro_tecnico(client, srv, monkeypatch, tmp_path, caplog):
    monkeypatch.setattr(srv, 'registro_dj', dj.Registro(str(tmp_path / 'dj')))
    caplog.set_level('DEBUG')
    assert client.post('/api/dj/registro', json=DATOS).status_code == 204
    [fichero] = (tmp_path / 'dj').iterdir()
    assert '«ponme rock»' in fichero.read_text('utf-8')
    assert 'ponme rock' not in caplog.text


@pytest.mark.parametrize('ruta', ['/dj/peticiones-2026-12.txt', '/data/dj/peticiones-2026-12.txt', '/../data/dj/peticiones-2026-12.txt'])
def test_el_registro_no_se_sirve(client, ruta):
    assert client.get(ruta).status_code == 404


# ── Playlists de YouTube para el Inicio ──

def _lista(id_, titulo='Lo mejor', video='aaaaaaaaaaa'):
    return {'id': id_, 'title': titulo, 'channel': 'Alguien',
            'thumbnails': [{'url': f'https://i.ytimg.com/vi/{video}/hq720.jpg?sqp=x'}]}


def test_las_listas_para_ti_dejan_fuera_canales_mezclas_y_lo_que_no_tiene_portada():
    encontradas = [
        _lista('UCQx48qoW1N4RAeNBocBkO7g'), _lista('RDaaaaaaaaaaa'), _lista('PLbuenabuena', 'Grandes\nÉxitos'),
        _lista('PLbuenabuena'), {'id': 'PLsinportada', 'title': 'Sin portada'},
        {**_lista('PLportadarara'), 'thumbnails': [{'url': 'https://malo.example/vi/aaaaaaaaaaa/x.jpg'}]}, None,
    ]
    assert dj.listas_encontradas(encontradas) == [
        {'id': 'PLbuenabuena', 'title': 'Grandes Éxitos', 'channel': 'Alguien', 'portada': 'aaaaaaaaaaa'}]


def test_las_listas_para_ti_se_buscan_una_vez_al_dia_por_artista():
    pedidas, hora = [], [0]
    listas = dj.ListasParaTi(lambda url, hasta: pedidas.append(url) or [_lista('PLbuenabuena')], reloj=lambda: hora[0])
    listas.de('Estopa')
    listas.de(' estopa ')
    assert len(pedidas) == 1
    listas.de('Estopa', parecidas=True)
    assert len(pedidas) == 2
    assert 'similares' in pedidas[1]
    hora[0] = 25 * 3600
    listas.de('Estopa')
    assert len(pedidas) == 3


def test_sin_resultados_no_se_guarda_y_sin_artista_no_se_busca():
    pedidas = []
    listas = dj.ListasParaTi(lambda url, hasta: pedidas.append(url) or [])
    assert listas.de('Nadie') == []
    listas.de('Nadie')
    assert len(pedidas) == 2
    with pytest.raises(dj.PeticionNoValida):
        listas.de(' . ')

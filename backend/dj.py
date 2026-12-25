"""
El DJ entiende lo que se le pide (plan 32, fase 2).

Un modelo pequeño (LFM3 1.7B, en un llama-server de la misma máquina) convierte
una petición —escrita o hablada— en una ficha con campos fijos. No propone
canciones, no escribe lo que se lee en pantalla ni decide qué suena: eso lo
hace la app, que es quien conoce la música de cada uno.

A él solo llega lo que las reglas de la app no han sabido leer
(features/dj/peticion.js): ni las listas ni la biblioteca salen del móvil.

Aquí está la lógica sin Flask, para poder probarla sin servidor ni modelo:

- `mensaje` y `cuerpo`: lo que lee el modelo, con unas pocas pistas (lo que tiene quien pide y suena como algo de lo dicho);
- `sanear_ficha`: lo que devuelve, repasado campo a campo;
- `Interprete`: una petición a la vez, con tope de tiempo, y un descanso si el
  modelo no contesta. Cualquier fallo es ModeloNoDisponible y la app sigue con
  sus reglas.

- `Estilos`: canciones de un estilo, sacadas de listas de YouTube («rock español
  de los 90», «jazz para cenar»), porque buscarlo a secas da mezclas de una hora;
- `Registro`: las peticiones escritas o habladas, en un .txt por mes, para
  revisar cada cierto tiempo qué se entiende mal. Sin nada que diga de quién
  son: ni cuenta, ni IP, ni dispositivo, ni la hora exacta.
"""

import json
import os
import re
import threading
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote_plus

import radio

MAX_TEXTO = 200
MAX_NOMBRE = 60
MAX_PISTAS = 6

ACCIONES = ('poner', 'cambiar_estilo', 'no_musical')
TIPOS_PISTA = {'artista': 'artista', 'cancion': 'canción'}

ESPERA_TURNO = 3       # segundos que se espera a que acabe otra petición
ESPERA_MODELO = 8      # y a que conteste el modelo
DESCANSO = 60          # tras un fallo, segundos sin volver a preguntarle

INSTRUCCIONES = '''Eres el intérprete de peticiones de un DJ musical. Conviertes la petición en JSON. No propones canciones.
Quien habla está oyendo música: aunque no diga la palabra música, casi todo es una petición para el DJ. Puede ser un audio transcrito, con palabras mal oídas.
- accion: "poner" si dice qué quiere o qué no quiere oír; "cambiar_estilo" si solo quiere otra cosa o deja que elija el DJ; "no_musical" solo si pide algo que un DJ no hace: el tiempo, cuentas, llamadas, mensajes, noticias.
- estilo: de 2 a 6 palabras con el género, la época, el idioma, el ánimo o la actividad. Vacío si solo nombra una canción o un artista.
- cancion: el título, solo si nombra una canción concreta. Suele ir tras «la de», «la canción» o «el tema».
- artistas: los cantantes o grupos que quiere oír, también tras «como» o «tipo». Un género no es un artista. Nunca los que no quiere.
- evitar: estilos, idiomas o artistas que no quiere.'''

EJEMPLOS = (
    ('algo de soul suave para la siesta', {'estilo': 'soul suave para la siesta'}),
    ('algo tipo Fito pero sin baladas', {'artistas': ['Fito'], 'evitar': ['baladas']}),
    ('temas de Queen, la de Bohemian Rhapsody', {'cancion': 'Bohemian Rhapsody', 'artistas': ['Queen']}),
    ('house', {'estilo': 'house'}),
    ('no me apetece esto', {'accion': 'cambiar_estilo'}),
    ('quita a Shakira', {'evitar': ['Shakira']}),
    ('pon la alarma a las siete', {'accion': 'no_musical'}),
)


class PeticionNoValida(ValueError):
    """Lo que ha llegado no es una petición."""


class ModeloNoDisponible(RuntimeError):
    """El modelo no está, está ocupado o no ha contestado algo que sirva."""


def _linea(valor, maximo=MAX_NOMBRE):
    """Texto de una línea, sin caracteres de control ni espacios de más."""
    if not isinstance(valor, str):
        return ''
    limpio = ''.join(c if unicodedata.category(c)[0] != 'C' else ' ' for c in valor)
    return re.sub(r'\s+', ' ', limpio).strip()[:maximo].strip()


def sanear_pistas(pistas):
    """Lo suyo que se parece a lo que dice: pocas y cortas."""
    salida = []
    for p in pistas if isinstance(pistas, list) else []:
        nombre = _linea(p.get('nombre')) if isinstance(p, dict) else ''
        if nombre and p.get('tipo') in TIPOS_PISTA:
            salida.append((p['tipo'], nombre))
    return salida[:MAX_PISTAS]


def mensaje(texto, pistas=()):
    """Lo que lee el modelo: el contexto que haya y, al final, la petición."""
    lineas = []
    if pistas:
        lineas.append('Puede referirse a: ' + ', '.join(f'{TIPOS_PISTA[t]} «{n}»' for t, n in pistas))
    lineas.append(f'Petición: {texto}')
    return '\n'.join(lineas)


def _ficha(**campos):
    return {'accion': 'poner', 'estilo': '', 'cancion': '', 'artistas': [], 'evitar': [], **campos}


def _esquema():
    varios = {'type': 'array', 'items': {'type': 'string', 'maxLength': MAX_NOMBRE}, 'maxItems': 3}
    campos = {
        'accion': {'type': 'string', 'enum': list(ACCIONES)},
        'estilo': {'type': 'string', 'maxLength': MAX_NOMBRE},
        'cancion': {'type': 'string', 'maxLength': MAX_NOMBRE},
        'artistas': varios,
        'evitar': varios,
    }
    return {'type': 'object', 'properties': campos, 'required': list(campos), 'additionalProperties': False}


ESQUEMA = _esquema()
SISTEMA = INSTRUCCIONES + '\nEjemplos:\n' + '\n'.join(
    f'"{q}" -> {json.dumps(_ficha(**f), ensure_ascii=False)}' for q, f in EJEMPLOS)


def cuerpo(texto, pistas=()):
    """La llamada a /v1/chat/completions. Las instrucciones van siempre igual: así el modelo las reutiliza."""
    return {
        'messages': [
            {'role': 'system', 'content': SISTEMA},
            {'role': 'user', 'content': mensaje(texto, pistas)},
        ],
        'temperature': 0,
        'max_tokens': 160,
        'cache_prompt': True,
        'chat_template_kwargs': {'enable_thinking': False},
        'response_format': {'type': 'json_schema', 'json_schema': {'name': 'peticion', 'strict': True, 'schema': ESQUEMA}},
    }


def sanear_ficha(crudo):
    """La ficha, campo a campo: lo que no encaja vuelve a su valor neutro."""
    if not isinstance(crudo, dict) or crudo.get('accion') not in ACCIONES:
        raise ModeloNoDisponible('respuesta sin sentido')

    def textos(clave):
        vistos = {}
        for v in crudo.get(clave) if isinstance(crudo.get(clave), list) else []:
            v = _linea(v)
            if v:
                vistos.setdefault(v.casefold(), v)
        return list(vistos.values())[:3]

    evitar = textos('evitar')
    fuera = {v.casefold() for v in evitar}
    return {
        'accion': crudo['accion'],
        'estilo': _linea(crudo.get('estilo')),
        'cancion': _linea(crudo.get('cancion')),
        'artistas': [a for a in textos('artistas') if a.casefold() not in fuera],
        'evitar': evitar,
    }


class Interprete:
    """
    Pregunta al modelo, de una petición en una. `enviar(cuerpo, espera)` hace la
    llamada y devuelve el JSON de la respuesta (o lanza lo que sea).

    Tras un fallo no se le vuelve a preguntar en un rato: sin esto, con el
    modelo caído cada petición al DJ esperaría entera antes de usar las reglas.
    """

    def __init__(self, enviar, espera=ESPERA_MODELO, turno=ESPERA_TURNO, descanso=DESCANSO, reloj=time.monotonic):
        self._enviar = enviar
        self._espera = espera
        self._turno = turno
        self._descanso = descanso
        self._reloj = reloj
        self._cerrojo = threading.Lock()
        self._hasta = 0

    def entender(self, texto, pistas=None):
        texto = _linea(texto, MAX_TEXTO)
        if not re.search(r'\w', texto):
            raise PeticionNoValida('La petición está vacía')
        if self._reloj() < self._hasta:
            raise ModeloNoDisponible('descansando')
        if not self._cerrojo.acquire(timeout=self._turno):
            raise ModeloNoDisponible('ocupado')
        try:
            respuesta = self._enviar(cuerpo(texto, sanear_pistas(pistas)), self._espera)
            crudo = json.loads(respuesta['choices'][0]['message']['content'])
        except (ValueError, KeyError, IndexError, TypeError) as e:
            # Contestó, pero mal: la siguiente puede ir bien
            raise ModeloNoDisponible('respuesta sin sentido') from e
        except Exception as e:
            self._hasta = self._reloj() + self._descanso
            raise ModeloNoDisponible(type(e).__name__) from e
        finally:
            self._cerrojo.release()
        return sanear_ficha(crudo)


# ========================================
# Canciones de un estilo
# ========================================

# Listas de YouTube Music hechas a mano por estilo: las que mejor aciertan
OFICIAL = 'RDCLAK5uy_'
RE_LISTA = re.compile(r'^[A-Za-z0-9_-]{10,64}$')
LISTAS_BUSCADAS = 10
LISTAS_LEIDAS = 3
CANCIONES_POR_LISTA = 60
MINIMO_POR_LISTA = 6          # con menos canciones sueltas, son recopilatorios de una hora
DURACION = (60, 600)
ESTILOS_TTL = 6 * 3600
ESTILOS_MAX = 200


def url_buscar_listas(estilo):
    """La búsqueda de YouTube con el filtro «Listas». La construye el servidor."""
    return f'https://www.youtube.com/results?search_query={quote_plus(estilo)}&sp=EgIQAw%3D%3D'


def es_lista(id_):
    """Una lista de verdad. El filtro de YouTube también cuela canales (UC…), y las mezclas (RD…) no son de nadie."""
    return isinstance(id_, str) and bool(RE_LISTA.match(id_)) and id_.startswith(('PL', 'OLAK5uy_', OFICIAL))


def elegir_listas(encontradas):
    """Los ids que se leen: primero las oficiales de YouTube Music, y sin tocar el orden lo demás."""
    ids = []
    for lista in encontradas or []:
        id_ = lista.get('id') if isinstance(lista, dict) else None
        if es_lista(id_) and id_ not in ids:
            ids.append(id_)
    return sorted(ids, key=lambda i: not i.startswith(OFICIAL))[:LISTAS_LEIDAS]


class Estilos:
    """
    Las canciones de un estilo: una lista de candidatas (como las de la radio)
    por cada lista de YouTube leída. Se guardan unas horas.

    `leer(url, hasta)` devuelve las entradas de la página, o lanza
    radio.MezclaNoDisponible.
    """

    def __init__(self, leer, ttl=ESTILOS_TTL, maximo=ESTILOS_MAX, reloj=time.monotonic):
        self._leer, self._ttl, self._maximo, self._reloj = leer, ttl, maximo, reloj
        self._cache = {}
        self._cerrojo = threading.Lock()

    def listas(self, estilo):
        estilo = _linea(estilo, MAX_NOMBRE)
        if len(re.findall(r'\w', estilo)) < 2:
            raise PeticionNoValida('Falta el estilo')
        clave = estilo.casefold()
        with self._cerrojo:
            guardado = self._cache.get(clave)
            if guardado and guardado[0] > self._reloj():
                return guardado[1]
        ids = elegir_listas(self._leer(url_buscar_listas(estilo), LISTAS_BUSCADAS))
        with ThreadPoolExecutor(max_workers=LISTAS_LEIDAS) as hilos:
            leidas = list(hilos.map(self._canciones, ids))
        salida = [canciones for canciones in leidas if len(canciones) >= MINIMO_POR_LISTA]
        # Sin nada no se guarda: puede ser un fallo pasajero de YouTube
        if salida:
            with self._cerrojo:
                while len(self._cache) >= self._maximo:
                    del self._cache[min(self._cache, key=lambda c: self._cache[c][0])]
                self._cache[clave] = (self._reloj() + self._ttl, salida)
        return salida

    def _canciones(self, id_):
        try:
            videos = self._leer(f'https://www.youtube.com/playlist?list={id_}', CANCIONES_POR_LISTA)
        except radio.MezclaNoDisponible:
            return []      # una lista que no se deja leer no estropea las demás
        return [c for c in radio.candidatas(videos, '') if c['duration'] and DURACION[0] <= c['duration'] <= DURACION[1]]


# ========================================
# Playlists de YouTube para el Inicio
# ========================================

PARA_TI = 6                   # las que se devuelven por búsqueda; el Inicio elige
RE_MINIATURA = re.compile(r'^https://i\.ytimg\.com/vi/([A-Za-z0-9_-]{11})/')


def listas_encontradas(videos):
    """Las listas de una búsqueda, con lo que se enseña de ellas. Pura."""
    salida = []
    for v in videos or []:
        id_ = v.get('id') if isinstance(v, dict) else None
        if not es_lista(id_) or any(lista['id'] == id_ for lista in salida):
            continue
        urls = [m.get('url') for m in v.get('thumbnails') or [] if isinstance(m, dict)]
        portada = next((m[1] for m in (RE_MINIATURA.match(u) for u in urls if isinstance(u, str)) if m), None)
        titulo = _linea(v.get('title'), 120)
        if not portada or not titulo:
            continue
        salida.append({'id': id_, 'title': titulo, 'channel': _linea(v.get('channel') or v.get('uploader') or '', 80), 'portada': portada})
    return salida[:PARA_TI]


class ListasParaTi:
    """
    Playlists que ya existen en YouTube: las de un artista o, con `parecidas`, las
    que lo juntan con otros. Una búsqueda por pareja, guardada un día para todos.
    `buscar(url, hasta)` devuelve las entradas de la página tal como las da yt-dlp.
    """

    def __init__(self, buscar, ttl=24 * 3600, maximo=500, reloj=time.monotonic):
        self._buscar, self._ttl, self._maximo, self._reloj = buscar, ttl, maximo, reloj
        self._cache = {}
        self._cerrojo = threading.Lock()

    def de(self, artista, parecidas=False):
        artista = _linea(artista, MAX_NOMBRE)
        if len(re.findall(r'\w', artista)) < 1:
            raise PeticionNoValida('Falta el artista')
        clave = (artista.casefold(), bool(parecidas))
        with self._cerrojo:
            guardado = self._cache.get(clave)
            if guardado and guardado[0] > self._reloj():
                return guardado[1]
        salida = listas_encontradas(self._buscar(url_buscar_listas(f'{artista} similares' if parecidas else artista), LISTAS_BUSCADAS))
        if salida:
            with self._cerrojo:
                while len(self._cache) >= self._maximo:
                    del self._cache[min(self._cache, key=lambda c: self._cache[c][0])]
                self._cache[clave] = (self._reloj() + self._ttl, salida)
        return salida


# ========================================
# Lo que se pide, para mejorar
# ========================================

DIAS_PETICIONES = 90                # lo dice la política de privacidad
MAX_REGISTRO = 5 * 1024 * 1024      # bytes por mes: de ahí no pasa aunque alguien lo llene adrede
ORIGENES = ('texto', 'voz')
VIAS = ('reglas', 'modelo', 'sin_modelo')     # quién la entendió; sin_modelo: hacía falta y no estaba
RESULTADOS = ('puesto', 'nada', 'sin_red', 'pocas', 'no_musical')
DESPUES = ('siguio', 'pidio_otra', 'otro_estilo')   # qué hizo quien la pidió en el minuto siguiente
CAMPOS_PLAN = ('accion', 'estilo', 'cancion', 'artistas', 'lista', 'fuente', 'energia', 'evitar')
NEUTROS = ('', 'cualquiera', 'igual')
RE_FICHERO = re.compile(r'^peticiones-(\d{4})-(\d{2})\.txt$')
CABECERA = (
    '# Lo que se le pide al DJ, para revisar qué se entiende mal (plan 32).\n'
    '# fecha y hora | origen | la entendió | resultado | después | petición → lo que se entendió\n'
)


def tapar(texto):
    """Sin correos ni números largos (teléfonos, tarjetas): a un DJ no le hacen falta."""
    texto = re.sub(r'\S+@\S+', '[correo]', texto)
    return re.sub(r'\+?\d(?:[\s.-]?\d){6,}', '[número]', texto)


def linea_registro(datos, ahora):
    """Una petición, en una línea. Lanza PeticionNoValida si falta algo o no encaja."""
    if not isinstance(datos, dict):
        raise PeticionNoValida('No es una petición')

    def limpio(v, maximo=MAX_NOMBRE):
        return tapar(_linea(v, maximo)).replace('|', '/')

    texto = limpio(datos.get('texto'), MAX_TEXTO)
    if not texto:
        raise PeticionNoValida('La petición está vacía')
    partes = []
    for clave, valores in (('origen', ORIGENES), ('via', VIAS), ('resultado', RESULTADOS), ('despues', DESPUES)):
        if datos.get(clave) not in valores:
            raise PeticionNoValida(f'{clave} no vale')
        partes.append(datos[clave])
    plan = datos.get('plan') if isinstance(datos.get('plan'), dict) else {}
    entendido = []
    for clave in CAMPOS_PLAN:
        v = plan.get(clave)
        v = ', '.join(filter(None, (limpio(x) for x in v[:3]))) if isinstance(v, list) else limpio(v)
        # El nombre de una lista es de cada uno: basta con saber que se reconoció
        if clave == 'lista' and v:
            v = 'sí'
        if v not in NEUTROS:
            entendido.append(f'{clave}: {v}')
    return ' | '.join([ahora.strftime('%Y-%m-%d %Hh'), *partes, f'«{texto}» → {"; ".join(entendido) or "nada"}']) + '\n'


class Registro:
    """Un fichero de texto por mes. Ninguna petición pasa de DIAS_PETICIONES: cada mes se borra cuando los cumple su día 1."""

    def __init__(self, carpeta, maximo=MAX_REGISTRO):
        self._carpeta = carpeta
        self._maximo = maximo
        self._cerrojo = threading.Lock()

    def apuntar(self, datos, ahora):
        linea = linea_registro(datos, ahora)
        ruta = os.path.join(self._carpeta, f'peticiones-{ahora:%Y-%m}.txt')
        with self._cerrojo:
            nuevo = not os.path.exists(ruta)
            if nuevo:
                os.makedirs(self._carpeta, exist_ok=True)
            elif os.path.getsize(ruta) >= self._maximo:
                return False
            with open(ruta, 'a', encoding='utf-8') as f:
                f.write((CABECERA if nuevo else '') + linea)
        return True

    def purgar(self, ahora):
        """Borra los meses cumplidos. Lo llama el barrido del servidor, una vez al día."""
        borrados = 0
        with self._cerrojo:
            for nombre in os.listdir(self._carpeta) if os.path.isdir(self._carpeta) else []:
                m = RE_FICHERO.match(nombre)
                if m and (ahora - ahora.replace(year=int(m[1]), month=int(m[2]), day=1)).days >= DIAS_PETICIONES:
                    os.remove(os.path.join(self._carpeta, nombre))
                    borrados += 1
        return borrados

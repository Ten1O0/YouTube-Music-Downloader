/**
 * El Inicio y los Ajustes (plan 31): qué sale en cada sección, los textos y
 * que el trabajo de fondo no se pare con el título que se encoge.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../frontend/src/features/inicio/modelo.js';
import { TEXTOS_INICIO } from '../../frontend/src/features/inicio/textos-inicio.js';
import { TEXTOS_AJUSTES } from '../../frontend/src/features/ajustes/textos-ajustes.js';
import { usuarioOcupado } from '../../frontend/src/ui/tareas.js';
import { leer } from './fuentes.mjs';

const DIA = 86_400_000;
const AHORA = new Date(2026, 11, 24, 17, 0).getTime();
const c = (id, artist = `Artista ${id}`, extra = {}) => ({ videoId: id, src: `idb://${id}`, title: `${artist} - ${id}`, artist, channel: artist, addedAt: new Date(AHORA - 100 * DIA).toISOString(), ...extra });
const lista = (id, extra = {}) => ({ id, name: id, songs: [c('a')], ...extra });

describe('accesos rápidos', () => {
    const automaticas = [lista('auto:recent'), lista('auto:top')];

    test('Favoritos primero; las listas que más se ponen, antes; seis como mucho', () => {
        const r = M.accesosRapidos({ favoritas: [c('a')], listas: ['1', '2', '3', '4', '5', '6'].map((x) => lista(x)), automaticas, recientes: ['5', '2'] });
        assert.deepEqual(r.map((l) => l.id), ['favorites', '5', 'auto:recent', '2', 'auto:top', '1']);
    });

    test('sin favoritos ni canciones en una lista, no salen', () => {
        assert.deepEqual(M.accesosRapidos({ listas: [lista('1', { songs: [] })] }), []);
    });
});

describe('las secciones', () => {
    const biblioteca = [c('a'), c('b'), c('d'), c('e', 'Artista e', { unavailable: true })];

    test('lo último: sin repetir, lo más reciente antes y solo lo que sigue estando', () => {
        const escuchas = [['a', 5], ['b', 3], ['a', 1], ['borrada', 0], ['e', 0]].map(([clave, d]) => ({ clave, t: AHORA - d * DIA }));
        assert.deepEqual(M.ultimasPuestas(escuchas, biblioteca).map((s) => s.videoId), ['a', 'b']);
    });

    test('hace tiempo: puestas varias veces y calladas; con menos de tres, la sección no sale', () => {
        const cont = (n, d) => ({ n, ultima: new Date(AHORA - d * DIA).toISOString() });
        assert.deepEqual(M.haceTiempo(biblioteca, { a: cont(3, 60), b: cont(9, 60), d: cont(2, 90) }, AHORA).map((s) => s.videoId), ['b', 'a', 'd']);
        assert.deepEqual(M.haceTiempo(biblioteca, { a: cont(3, 60), b: cont(9, 2), d: cont(2, 90) }, AHORA), []);
    });

    test('para descubrir parte de dos artistas distintos, lo más puesto este mes', () => {
        const dos = [c('a', 'Izal'), c('b', 'Izal'), c('d', 'Estopa')];
        const escuchas = ['a', 'a', 'b', 'd'].map((clave) => ({ clave, t: AHORA - DIA }));
        assert.deepEqual(M.semillasParaDescubrir(escuchas, dos, AHORA).map((s) => s.videoId), ['a', 'd']);
        assert.equal(M.semillasParaDescubrir([], dos, AHORA).length, 2, 'sin escuchas, las últimas añadidas');
    });
});

describe('textos', () => {
    for (const [nombre, T] of [['Inicio', TEXTOS_INICIO], ['Ajustes', TEXTOS_AJUSTES]]) {
        test(`${nombre}: en los seis idiomas, con las mismas claves y ninguna vacía`, () => {
            assert.deepEqual(Object.keys(T).sort(), ['de', 'en', 'es', 'fr', 'pt', 'zh']);
            for (const [idioma, textos] of Object.entries(T)) {
                assert.deepEqual(Object.keys(textos).sort(), Object.keys(T.es).sort(), idioma);
                for (const [k, t] of Object.entries(textos)) assert.ok(t.trim(), `${idioma}.${k}`);
            }
        });
    }

    test('cada fila de Ajustes lleva a un panel que existe', () => {
        const HTML = leer('frontend/index.html');
        const filas = [...HTML.matchAll(/data-ir="(\w+)"/g)].map((m) => m[1]);
        assert.deepEqual([...new Set(filas)].sort(), ['app', 'cuenta', 'datos', 'descargas', 'dj', 'idioma', 'reproduccion']);
        for (const f of filas) assert.ok(HTML.includes(`data-panel="${f}"`), f);
    });
});

describe('el trabajo de fondo', () => {
    test('una animación ligada al scroll no lo para: está siempre «en marcha»', () => {
        const antes = globalThis.document;
        const timeline = {};
        const animacion = (t) => ({ playState: 'running', timeline: t, effect: { getTiming: () => ({ iterations: 1 }) } });
        try {
            globalThis.document = { timeline, getAnimations: () => [animacion({ source: 'scroll' })] };
            assert.equal(usuarioOcupado(), false);
            globalThis.document = { timeline, getAnimations: () => [animacion(timeline)] };
            assert.equal(usuarioOcupado(), true);
        } finally {
            globalThis.document = antes;
        }
    });
});

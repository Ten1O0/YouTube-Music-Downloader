/** El límite de canciones al día desde la nube y «Playlists para ti» (plan 36). */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { PREFIJO_YT, repartir, sigueEnYoutube, tusArtistas } from '../../frontend/src/features/inicio/listas-yt-modelo.js';
import { app, plain } from './harness.mjs';
import { leer } from './fuentes.mjs';

const { gastadas: gastadasDe, lasQueCaben: caben, AL_DIA, AVISO_QUEDAN } = app().api;
const gastadas = (...a) => plain(gastadasDe(...a));
const lasQueCaben = (...a) => plain(caben(...a));
const v = (videoId) => ({ videoId });

describe('el límite de la nube', () => {
    test('cuentan las de hoy, una vez cada una, y descargarla devuelve su hueco', () => {
        const estado = { dia: '2026-12-25', ids: ['a', 'b', 'a', 'c', 7] };
        assert.deepEqual(gastadas(estado, '2026-12-25'), ['a', 'b', 'c']);
        assert.deepEqual(gastadas(estado, '2026-12-25', new Set(['b'])), ['a', 'c']);
        assert.deepEqual(gastadas(estado, '2026-12-26'), []);
        for (const roto of [null, {}, { dia: '2026-12-25', ids: 'a' }]) assert.deepEqual(gastadas(roto, '2026-12-25'), []);
    });

    test('se preparan las que ya cuentan y, de las nuevas, las que queden', () => {
        assert.deepEqual(lasQueCaben([v('a'), v('n1'), v('b'), v('n2'), v('n1')], ['a', 'b'], 3).map((s) => s.videoId), ['a', 'n1', 'b', 'n1']);
        assert.deepEqual(lasQueCaben([v('n1')], ['a', 'b'], 2), []);
    });

    test('con cuenta son más, y el aviso llega antes de acabarse', () => {
        assert.ok(AL_DIA.conCuenta > AL_DIA.sinCuenta && AVISO_QUEDAN < AL_DIA.sinCuenta);
    });
});

describe('Playlists para ti', () => {
    const AHORA = Date.UTC(2026, 11, 25);
    const c = (videoId, artist) => ({ videoId, artist, track: videoId, title: `${artist} - ${videoId}`, channel: artist });

    test('los artistas que más suenan estos dos meses, no los de hace un año', () => {
        const biblioteca = [c('a1', 'Uno'), c('a2', 'Uno'), c('a3', 'Uno'), c('b1', 'Dos'), c('c1', 'Tres')];
        const escuchas = [...Array(5).fill({ clave: 'b1', t: AHORA - 1000 }), ...Array(50).fill({ clave: 'c1', t: AHORA - 365 * 86_400_000 })];
        assert.deepEqual(tusArtistas(escuchas, biblioteca, AHORA), ['Dos', 'Uno', 'Tres']);
        assert.deepEqual(tusArtistas([], [], AHORA), []);
    });

    test('dos por búsqueda, intercaladas, sin repetir y antes las que no vio ayer', () => {
        const l = (...ids) => ids.map((id) => ({ id }));
        const r = repartir([{ artista: 'Uno', listas: l('x', 'y', 'z') }, { artista: 'Dos', parecidas: true, listas: l('y', 'w', 'q') }], new Set(['x']));
        assert.deepEqual(r.map((x) => [x.id, x.artista]), [['y', 'Uno'], ['w', 'Dos'], ['z', 'Uno'], ['q', 'Dos']]);
    });

    test('las borradas o privadas en YouTube no se enseñan', () => {
        assert.deepEqual([{ title: null }, { title: '' }, { title: '[Deleted video]' }, { title: '[Private video]' }, { title: 'Una' }].map(sigueEnYoutube), [false, false, false, false, true]);
    });

    test('se abren como automáticas: ni se editan ni se guardan solas', () => {
        assert.ok(PREFIJO_YT.startsWith('auto:'));
        assert.match(leer('frontend/src/features/playlists/helpers.js'), /auto:yt:/);
    });
});

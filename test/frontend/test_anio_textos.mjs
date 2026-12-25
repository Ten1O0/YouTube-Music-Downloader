/**
 * Los textos de «Tu año en un disco» en los seis idiomas (plan 35). Van aparte de
 * los de la app, así que test_i18n no los mira.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { hablante } from '../../frontend/src/features/wrapped/textos.js';

const IDIOMAS = ['es', 'en', 'fr', 'de', 'pt', 'zh'];
const TABLAS = Object.fromEntries(await Promise.all(IDIOMAS.map(async (i) => [i, (await import(`../../frontend/src/features/wrapped/textos/${i}.js`)).default])));
const huecos = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('las seis tablas', () => {
    for (const idioma of IDIOMAS.slice(1)) {
        test(`${idioma}: las mismas claves que el español, con los mismos datos dentro`, () => {
            assert.deepEqual(Object.keys(TABLAS[idioma]).sort(), Object.keys(TABLAS.es).sort());
            for (const [clave, texto] of Object.entries(TABLAS[idioma])) {
                assert.ok(texto.trim(), `${clave} vacío`);
                assert.deepEqual(huecos(texto), huecos(TABLAS.es[clave]), clave);
            }
        });
    }
});

describe('cómo se dicen las cosas', () => {
    test('los ratos llevan dos unidades como mucho, y el singular bien', () => {
        const h = hablante('es', TABLAS.es);
        assert.deepEqual(h.rato(8 * 60 + 25), ['8 horas', '25 minutos']);
        assert.deepEqual(h.rato(1441), ['1 día']);
        assert.deepEqual(h.rato(61), ['1 hora', '1 minuto']);
        assert.deepEqual(h.rato(0), ['0 minutos']);
        assert.equal(h.unir(['1 hora', '1 minuto']), '1 hora y 1 minuto');
    });

    test('ningún texto deja un hueco sin rellenar', () => {
        for (const idioma of IDIOMAS) {
            const h = hablante(idioma, TABLAS[idioma]);
            for (const [clave, texto] of Object.entries(TABLAS[idioma])) {
                const valores = Object.fromEntries(huecos(texto).map((k) => [k, 'X']));
                assert.doesNotMatch(h.t(clave, valores), /[{}]/, `${idioma} ${clave}`);
            }
        }
    });

    test('un título con HTML sale escapado', () => {
        const h = hablante('es', TABLAS.es);
        const dicho = h.rico('horas_suena', { cancion: '<img src=x onerror=alert(1)>' }).toString();
        assert.match(dicho, /<b>&lt;img/);
        assert.doesNotMatch(dicho, /<img/);
    });
});

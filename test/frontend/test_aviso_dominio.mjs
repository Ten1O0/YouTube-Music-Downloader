/**
 * Aviso de cambio de dirección (ui/aviso-dominio.js): solo en la web servida por
 * music.dannarita.es, nunca en la APK ni en la dirección nueva, y callado 3 días
 * tras «Más tarde».
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { debeMostrarse, esDireccionAntigua, SILENCIO_MS } from '../../frontend/src/ui/aviso-dominio-reglas.js';

describe('esDireccionAntigua', () => {
    test('reconoce la dirección antigua y sus subdominios', () => {
        assert.equal(esDireccionAntigua('music.dannarita.es'), true);
        assert.equal(esDireccionAntigua('MUSIC.DANNARITA.ES'), true);
        assert.equal(esDireccionAntigua('dannarita.es'), true);
    });

    test('no confunde la nueva ni dominios parecidos', () => {
        assert.equal(esDireccionAntigua('music.dannarita.com'), false);
        assert.equal(esDireccionAntigua('dannarita.com'), false);
        assert.equal(esDireccionAntigua('music.dannarita.es.evil.com'), false);
        assert.equal(esDireccionAntigua('xdannarita.es'), false);
        assert.equal(esDireccionAntigua('localhost'), false);
        assert.equal(esDireccionAntigua(undefined), false);
    });
});

describe('debeMostrarse', () => {
    const ahora = 1_800_000_000_000;

    test('en la web de la dirección antigua, la primera vez, sí', () => {
        assert.equal(debeMostrarse({ hostname: 'music.dannarita.es', ahora }), true);
    });

    test('en la dirección nueva, no', () => {
        assert.equal(debeMostrarse({ hostname: 'music.dannarita.com', ahora }), false);
    });

    test('en la APK, no, aunque el nombre de host coincida', () => {
        assert.equal(debeMostrarse({ hostname: 'music.dannarita.es', nativa: true, ahora }), false);
    });

    test('tras «Más tarde», calla 3 días y luego vuelve', () => {
        const cerradoEn = ahora - 1000;
        assert.equal(debeMostrarse({ hostname: 'music.dannarita.es', cerradoEn, ahora }), false);
        assert.equal(debeMostrarse({ hostname: 'music.dannarita.es', cerradoEn: ahora - SILENCIO_MS + 1, ahora }), false);
        assert.equal(debeMostrarse({ hostname: 'music.dannarita.es', cerradoEn: ahora - SILENCIO_MS - 1, ahora }), true);
    });

    test('un valor guardado roto no lo silencia', () => {
        for (const cerradoEn of ['', 'x', null, undefined, '0', 'NaN']) {
            assert.equal(debeMostrarse({ hostname: 'music.dannarita.es', cerradoEn, ahora }), true, String(cerradoEn));
        }
    });
});

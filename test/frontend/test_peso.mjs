/**
 * Lo que ocupará una canción y si cabe (plan 38).
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { pesoDeCancion, pesoDeVarias, textoBytes, textoPeso } from '../../frontend/src/core/peso.js';
import { avisoDeEspacio, TEXTOS_ESPACIO } from '../../frontend/src/features/nube/aviso-espacio.js';

/** Duración y bytes de 19 descargas reales en m4a, sin nada que diga de qué canción son. */
const REALES = [[133, 2928277], [135, 3177197], [150, 2542365], [188, 4658318], [193, 4571335], [197, 3372603], [202, 3942296],
    [212, 4271753], [217, 5626212], [222, 4011615], [224, 5226948], [237, 4826313], [247, 4542164], [247, 4893852],
    [250, 4939011], [272, 5776922], [293, 6724888], [304, 6026995], [310, 5592776]];

describe('lo que ocupará', () => {
    test('se parece a lo que ocupan de verdad: ninguna se va más de 1,5 MB, y juntas, menos de un 5 %', () => {
        for (const [duration, bytes] of REALES) {
            assert.ok(Math.abs(pesoDeCancion({ duration }) - bytes) < 1.5e6, `${duration} s`);
        }
        const suma = REALES.reduce((n, [, b]) => n + b, 0);
        const estimada = pesoDeVarias(REALES.map(([duration]) => ({ duration })));
        assert.ok(Math.abs(estimada - suma) / suma < 0.05, `${estimada} frente a ${suma}`);
    });

    test('en mp3 ocupa más, y sin duración cuenta como una canción normal', () => {
        assert.ok(pesoDeCancion({ duration: 200 }, 'mp3') > pesoDeCancion({ duration: 200 }, 'm4a'));
        assert.equal(textoPeso(pesoDeCancion({}), 'es'), '~5 MB');
        assert.equal(textoPeso(0), '');
        assert.equal(pesoDeVarias([{}, {}]), 2 * pesoDeCancion({}));
        assert.equal(pesoDeVarias([]), 0);
    });

    test('se lee en MB y, desde 1 GB, en GB con un decimal', () => {
        assert.equal(textoPeso(4.6e6, 'es'), '~5 MB');
        assert.equal(textoBytes(300, 'es'), '1 MB');
        assert.equal(textoBytes(999.6e6, 'es'), '1 GB');
        assert.equal(textoBytes(2.14e9, 'es'), '2,1 GB');
        assert.equal(textoBytes(2.14e9, 'en'), '2.1 GB');
    });
});

describe('si caben', () => {
    test('el espacio libre exacto se dice siempre; el cupo del navegador, solo si no caben', () => {
        assert.deepEqual(avisoDeEspacio(50e6, 8.9e9), { texto: 'Te quedan 8,9 GB libres', noCabe: false });
        assert.deepEqual(avisoDeEspacio(50e6, 8.9e9, { exacto: false }), { texto: '', noCabe: false });
        assert.deepEqual(avisoDeEspacio(2e9, 1.3e9, { exacto: false }), { texto: 'No caben: te quedan 1,3 GB libres', noCabe: true });
    });

    test('justas, caben; y sin saber el espacio no dice nada', () => {
        assert.equal(avisoDeEspacio(900e6, 1e9).noCabe, false);
        assert.deepEqual(avisoDeEspacio(50e6, NaN), { texto: '', noCabe: false });
        assert.deepEqual(avisoDeEspacio(0, 1e9), { texto: '', noCabe: false });
    });

    test('está en los seis idiomas', () => {
        assert.deepEqual(Object.keys(TEXTOS_ESPACIO).sort(), ['de', 'en', 'es', 'fr', 'pt', 'zh']);
        for (const t of Object.values(TEXTOS_ESPACIO)) for (const k of ['libres', 'noCaben']) assert.match(t[k], /\{libre\}/);
    });
});

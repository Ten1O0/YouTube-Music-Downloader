/** Cuándo se ha acabado de hablar (plan 32, fase 3). */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { esperaTras, nuevoSilencio, TOPE_MS } from '../../frontend/src/features/dj/silencio.js';

/** Pasa tramos [segundos, nivel] y devuelve cuándo corta (s) y cómo. Con algo de vaivén, como un micrófono. */
function pasar(...tramos) {
    const s = nuevoSilencio();
    let t = 0;
    for (const [segundos, nivel] of tramos) {
        for (let i = 0; i < segundos * 20; i++) {
            t += 0.05;
            const que = s.mirar(nivel * (i % 2 ? 0.92 : 1.08), 50);
            if (que !== 'sigue') return { que, t };
        }
    }
    return { que: 'sigue', t };
}

describe('cuándo se deja de escuchar', () => {
    test('una frase y silencio: corta a los dos segundos', () => {
        const { que, t } = pasar([0.5, 0.0005], [4, 0.05], [5, 0.0005]);
        assert.equal(que, 'fin');
        assert.ok(t > 6.2 && t < 7.3, `${t}`);
    });

    test('quien ha dicho poco y duda tiene más tiempo', () => {
        const { que, t } = pasar([0.3, 0.0005], [1.5, 0.05], [2.4, 0.0005], [3, 0.05], [5, 0.0005]);
        assert.equal(que, 'fin');
        assert.ok(t > 9, `${t}`);
    });

    test('con el ruido de un coche también se nota cuándo se calla', () => {
        const { que, t } = pasar([0.5, 0.006], [4, 0.05], [6, 0.006]);
        assert.equal(que, 'fin');
        assert.ok(t > 6 && t < 9, `${t}`);
    });

    test('nadie habla: se dice, y un golpe no cuenta', () => {
        assert.deepEqual(pasar([10, 0.0005]).que, 'nada');
        assert.deepEqual(pasar([1, 0.0005], [0.1, 0.2], [9, 0.0005]).que, 'nada');
    });

    test('si el ruido lo tapa todo, se manda igual', () => {
        const { que, t } = pasar([20, 0.03]);
        assert.equal(que, 'fin');
        assert.ok(t < 12.2);
    });

    test('nunca pasa del tope', () => {
        const { que, t } = pasar([30, 0.0005 * 1], [0, 0]);
        assert.equal(que, 'nada');
        assert.ok(t * 1000 <= TOPE_MS);
        const largo = pasar(...Array.from({ length: 20 }, (_, i) => [1, i % 2 ? 0.06 : 0.0005]));
        assert.ok(largo.t * 1000 <= TOPE_MS + 60);
    });
});

describe('cuánto se espera tras la última palabra', () => {
    test('con la frase dicha, dos segundos y medio; con poco dicho, algo más', () => {
        assert.equal(esperaTras('Oye DJ, ponme rock de los noventa.'), 2_500);
        assert.equal(esperaTras('Estopa'), 3_200);
    });

    test('a medias («algo de…», «mmm») se deja pensar', () => {
        for (const t of ['Oye, DJ, pon algo de…', 'No sé muy bien qué escuchar, mmm', 'play something like', 'joue du', '', '…']) assert.equal(esperaTras(t), 4_000, t);
    });
});

/**
 * El avance de una descarga y la luz que lo enseña (plan 40): nunca salta,
 * nunca vuelve atrás, y al terminar cierra el círculo.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Marcha, metaDe, tramoDe } from '../../frontend/src/ui/motion/marcha.js';
import { Vuelta } from '../../frontend/src/ui/motion/luz.js';
import { alturasDeVoz } from '../../frontend/src/features/dj/voz.js';

/** Los valores que se ven, a 60 fotogramas por segundo. */
function correr(marcha, segundos, dt = 1 / 60) {
    const vistos = [];
    for (let t = 0; t < segundos; t += dt) vistos.push(marcha.avanzar(dt));
    return vistos;
}
const saltoMayor = (v) => Math.max(...v.slice(1).map((x, i) => x - v[i]));

describe('por dónde va una descarga', () => {
    test('cada etapa tiene su tramo, con el porcentaje de verdad', () => {
        assert.deepEqual(tramoDe({ status: 'starting' }), { fase: 'preparar' });
        assert.equal(metaDe(tramoDe({ status: 'downloading', current: 0 })), 0, 'sin saber nada no se inventa un 50 %');
        assert.equal(metaDe(tramoDe({ status: 'downloading', percent: '45.0%' })), 36);
        assert.equal(tramoDe({ status: 'downloading', percent: '100%' }).fase, 'convertir');
        assert.equal(metaDe(tramoDe({ status: 'complete' })), 90, 'hecha en la nube no es guardada aquí');
        assert.equal(metaDe({ fase: 'recoger', parte: 0.5 }), 95);
    });

    test('en una lista cuentan las hechas y lo que lleva la de ahora', () => {
        assert.equal(tramoDe({ current: 1, percent: '50%' }, 4).parte, 0.375);
        assert.equal(tramoDe({ current: 0 }, 4).fase, 'preparar');
        assert.equal(tramoDe({ current: 9 }, 4).parte, 1);
    });

    test('una descarga instantánea pasa por todos los números en menos de dos segundos', () => {
        const m = new Marcha();
        m.apuntar({ terminada: true });
        const v = correr(m, 2);
        assert.ok(saltoMayor(v) < 4, `saltó ${saltoMayor(v)}`);
        assert.equal(v.at(-1), 100);
        assert.equal(new Set(v.map(Math.round)).size > 40, true);
    });

    test('de 0 a 45 y a 100 de golpe, como cuenta yt-dlp un vídeo corto: sin saltos ni vuelta atrás', () => {
        const m = new Marcha();
        const v = [];
        for (const percent of ['0.0%', '45.0%', '100%']) { m.apuntar({ tramo: tramoDe({ status: 'downloading', percent }) }); v.push(...correr(m, 0.4)); }
        m.apuntar({ tramo: { fase: 'preparar' } });
        v.push(...correr(m, 0.2));
        m.apuntar({ terminada: true });
        v.push(...correr(m, 1.5));
        assert.ok(v.every((x, i) => !i || x >= v[i - 1]), 'volvió atrás');
        assert.ok(saltoMayor(v) < 4);
        assert.equal(v.at(-1), 100);
    });

    test('lo que no se puede medir avanza cada vez más despacio y no llega al final', () => {
        const m = new Marcha();
        m.apuntar({ tramo: { fase: 'convertir' } });
        const v = correr(m, 60);
        assert.ok(v.at(-1) > 88 && v.at(-1) < 90, String(v.at(-1)));
    });

    test('con la app parada un rato no da un salto al volver', () => {
        const m = new Marcha();
        m.apuntar({ percent: 80 });
        assert.ok(m.avanzar(30) < 12);
    });
});

describe('la luz del borde', () => {
    test('gira mientras no se sabe, sigue desde donde iba y cierra una sola vuelta', () => {
        const luz = new Vuelta();
        for (let i = 0; i < 200; i++) luz.avanzar(1 / 60, null);
        assert.ok(luz.largo > 0.2 && luz.largo < 0.5, 'la estela no llena el borde');
        let antes = luz.fin;
        for (let i = 0; i < 240; i++) {
            luz.avanzar(1 / 60, Math.min(1, i / 180));
            assert.ok(luz.fin >= antes - 0.002, 'la luz retrocede');
            antes = luz.fin;
        }
        assert.ok(luz.cerrada);
        assert.ok(luz.largo > 0.98);
    });
});

describe('las barras de la voz', () => {
    test('los graves en el centro, simétricas, y en silencio respiran sin pararse', () => {
        const alto = alturasDeVoz([1, 0.6, 0.3, 0.1, 0], 0);
        assert.equal(alto.length, 9);
        assert.equal(alto[4], 1);
        for (let i = 0; i < 4; i++) assert.equal(alto[i], alto[8 - i]);
        const a = alturasDeVoz([0, 0, 0, 0, 0], 0), b = alturasDeVoz([0, 0, 0, 0, 0], 0.7);
        assert.ok(Math.max(...a, ...b) < 0.13);
        assert.notDeepEqual(a, b);
    });
});

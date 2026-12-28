/**
 * Las canciones de la nube que entraron con una lista (plan 42): se van con
 * ella, y nunca se toca lo descargado, lo favorito ni lo de otra lista.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { TEXTOS_SUELTAS, cancionesSueltas, seVanConLista } from '../../frontend/src/features/nube/sin-lista.js';
import { aplicarRemotos, diferenciasBiblioteca } from '../../frontend/src/features/sync/fusion.js';
import { validarCancion } from '../../frontend/src/features/sync/validar.js';

const id = (n) => `cancion000${n}`;
const nube = (n) => ({ videoId: id(n), src: `nube://${id(n)}`, nube: true, title: `T${n}` });
const aqui = (n) => ({ videoId: id(n), src: `idb://${id(n)}`, title: `T${n}` });
const ids = (l) => l.map((s) => s.videoId);
const esFavorita = (v) => v === id(3);

describe('las de la nube que se van', () => {
    const biblioteca = [aqui(1), nube(2), nube(3), nube(4), nube(5), nube(6)];

    test('con su lista: ni descargadas, ni favoritas, ni las de otra lista, ni las de fuera', () => {
        const lista = { songs: [aqui(1), nube(2), nube(3), nube(4)] };
        assert.deepEqual(ids(seVanConLista(lista, { biblioteca, quedan: [{ songs: [nube(4)] }], esFavorita })), [id(2)]);
        assert.deepEqual(seVanConLista({}, { biblioteca, quedan: [], esFavorita }), []);
    });

    test('las sueltas de antes: tampoco las que alguna vez se descargaron', () => {
        const r = cancionesSueltas({ biblioteca, listas: [{ songs: [nube(4)] }], esFavorita, descargadas: new Set([id(5)]) });
        assert.deepEqual(ids(r), [id(2), id(6)]);
    });

    test('en los seis idiomas, con su número', () => {
        assert.deepEqual(Object.keys(TEXTOS_SUELTAS).sort(), ['de', 'en', 'es', 'fr', 'pt', 'zh']);
        for (const t of Object.values(TEXTOS_SUELTAS)) {
            assert.ok(t.quitar);
            for (const k of ['conLista', 'hay']) { assert.match(t[k].other, /\{n\}/); assert.match(t[k].one, /1/); }
        }
    });
});

describe('y en los demás dispositivos', () => {
    test('el borrado lo dice solo si se fue con su lista', () => {
        const datos = (o) => diferenciasBiblioteca([nube(2)], [], o)[0].datos;
        assert.deepEqual(datos({ soloNube: true }), { videoId: id(2), soloNube: true });
        assert.deepEqual(datos(), { videoId: id(2) });
    });

    test('donde está descargada se queda y vuelve a la cuenta; donde está en la nube se va', () => {
        const remota = validarCancion({ videoId: id(2), deleted: true, soloNube: true });
        const tenida = aplicarRemotos({ biblioteca: [aqui(2)], listas: [{ id: '1', songs: [aqui(2)] }] }, { biblioteca: [remota], listas: [] });
        assert.deepEqual([ids(tenida.biblioteca), ids(tenida.devueltas), tenida.borradas, tenida.listas[0].songs.length], [[id(2)], [id(2)], [], 1]);
        const enNube = aplicarRemotos({ biblioteca: [nube(2)], listas: [] }, { biblioteca: [remota], listas: [] });
        assert.deepEqual([enNube.biblioteca, enNube.devueltas], [[], []]);
        const normal = aplicarRemotos({ biblioteca: [aqui(2)], listas: [] }, { biblioteca: [{ ...remota, soloNube: undefined }], listas: [] });
        assert.deepEqual([normal.biblioteca, ids(normal.borradas)], [[], [id(2)]]);
    });
});

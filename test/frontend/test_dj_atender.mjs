/**
 * De lo entendido a lo que suena (plan 32, fase 2): de dónde salen las
 * canciones, en qué orden, y lo que no se quiere oír. Con una nube de mentira.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { bloqueDePlan, deDonde, permitida, vetar } from '../../frontend/src/features/dj/atender.js';
import { conEnergia, conocer } from '../../frontend/src/features/dj/bloques.js';
import { consejo } from '../../frontend/src/features/dj/consejo.js';

const ARTISTAS = ['Izal', 'Estopa', 'Leiva', 'Rosalía'];
const biblioteca = Array.from({ length: 24 }, (_, i) => {
    const artist = ARTISTAS[i % 4];
    const nube = i >= 16;
    return { videoId: `v${i}`, src: nube ? `nube://v${i}` : `idb://v${i}`, nube, title: `${artist} - Tema ${i}`, track: `Tema ${i}`, artist, channel: artist, duration: 200, loudness: { lufs: -20 + i / 2 } };
});
const listas = [{ name: 'Gimnasio', songs: [...biblioteca.slice(0, 4), biblioteca[17], { videoId: 'z', title: 'Sin audio' }] }];
const PLAN = { accion: 'poner', estilo: '', cancion: '', artistas: [], lista: '', fuente: 'cualquiera', energia: 'igual', evitar: [], nuevas: false, olvidadas: false };
const r = (id, artista, tema) => ({ id, title: `${artista} - ${tema}`, channel: artista, duration: 200 });
const NUEVAS = Array.from({ length: 8 }, (_, i) => r(`n${i}`, `Nuevo ${i}`, `Canción ${i}`));

function dj(o = {}) {
    const favoritas = new Set(['v1', 'v2', 'v5', 'v6', 'v9']);
    return { biblioteca, yo: conocer({ biblioteca, esFavorita: (s) => favoritas.has(s.videoId) }), conNube: true, soloMias: false, veto: null, memoria: { sonadas: new Set(), artistasPuestos: new Set() }, ...o };
}
function nubeCon({ busca = NUEVAS, mezcla = NUEVAS, estilo = [] } = {}) {
    const pedido = [];
    return { pedido, buscar: async (t) => { pedido.push(t); return busca; }, mezcla: async () => mezcla, estilo: async (t) => { pedido.push(t); return estilo; } };
}
const pon = (plan, { yo = dj(), nube = nubeCon(), suena = null } = {}) => bloqueDePlan({ ...PLAN, ...plan }, yo, { listas, nube, suena });
const ids = (b) => b.canciones.map((s) => s.videoId);

describe('de lo tuyo', () => {
    test('una lista: solo lo suyo que puede sonar, sin buscar nada', async () => {
        const nube = nubeCon();
        const b = await pon({ lista: 'Gimnasio' }, { nube });
        assert.ok(b.canciones.length >= 3 && ids(b).every((id) => ['v0', 'v1', 'v2', 'v3', 'v17'].includes(id)));
        assert.equal(b.dato.lista, 'Gimnasio');
        assert.deepEqual(nube.pedido, []);
    });

    test('sin conexión, de una lista solo lo descargado; «descargadas» nunca saca lo de la nube', () => {
        const yo = dj({ conNube: false });
        assert.ok(deDonde({ ...PLAN, lista: 'Gimnasio' }, yo, listas).every((s) => !s.nube));
        assert.equal(deDonde({ ...PLAN, fuente: 'descargadas' }, dj(), listas).length, 16);
        assert.equal(deDonde({ ...PLAN, fuente: 'mias' }, dj(), listas).length, 24);
    });

    test('un estilo entre lo tuyo: las de los artistas que la nube da para él', async () => {
        const nube = nubeCon({ estilo: [[r('x1', 'Leiva', 'Una'), r('x2', 'Otro', 'Dos')]] });
        const b = await pon({ fuente: 'mias', estilo: 'rock' }, { nube });
        assert.equal(b.tipo, 'tuyasDe');
        assert.ok(b.canciones.every((s) => s.artist === 'Leiva'));
    });

    test('con pocas del estilo, mira también las mezclas de esas listas', async () => {
        const nube = nubeCon({ estilo: [[r('x1', 'Otro', 'Una')]], mezcla: [r('x2', 'Rosalía', 'Dos')] });
        const b = await pon({ fuente: 'mias', estilo: 'flamenco' }, { nube });
        assert.ok(b.canciones.length >= 3 && b.canciones.every((s) => s.artist === 'Rosalía'));
    });

    test('si no sabe cuáles son de ese estilo, pone de ahí y lo dice', async () => {
        const b = await pon({ fuente: 'favoritas', estilo: 'zarzuela' });
        assert.equal(b.tipo, 'tuyasSin');
        assert.ok(ids(b).every((id) => ['v1', 'v2', 'v5', 'v6', 'v9'].includes(id)));
    });
});

describe('de la nube', () => {
    test('una canción: esa la primera aunque haya que esperarla, y detrás las parecidas', async () => {
        const nube = nubeCon({ busca: [r('otra', 'X', 'Nada que ver'), r('esa', 'Miki Matsubara', 'Stay With Me')] });
        const b = await pon({ cancion: 'Stay With Me', artistas: ['Miki Matsubara'] }, { nube });
        assert.equal(ids(b)[0], 'esa');
        assert.ok(b.enOrden && b.canciones.length > 3);
        assert.deepEqual(nube.pedido, ['Stay With Me Miki Matsubara', 'Stay With Me']);
    });

    test('un artista mal oído no despista: gana la búsqueda que da ese título', async () => {
        const nube = { ...nubeCon(), buscar: async (t) => (t.includes('Caballo') ? [r('c', 'Granja', 'El caballo')] : [r('m', 'Miki', 'Mayonaka no Door / Stay With Me')]) };
        assert.equal(ids(await pon({ cancion: 'Stay With Me', artistas: ['Caballo', 'Noca no Dor'] }, { nube }))[0], 'm');
    });

    test('un título mal oído: la primera que da la búsqueda', async () => {
        assert.equal(ids(await pon({ cancion: 'Noca no Dor' }))[0], 'n0');
    });

    test('antes la original que un remix o la letra, salvo que se pida', async () => {
        const nube = nubeCon({ busca: [r('l', 'Canal', 'Flaca (lyrics)'), r('x', 'Otro', 'Flaca tik tok remix'), r('o', 'Calamaro', 'Flaca')] });
        assert.equal(ids(await pon({ cancion: 'Flaca' }, { nube }))[0], 'o');
        assert.equal(ids(await pon({ cancion: 'Flaca remix' }, { nube: nubeCon({ busca: [r('o', 'Calamaro', 'Flaca'), r('x', 'Otro', 'Flaca remix')] }) }))[0], 'x');
        assert.equal(ids(await pon({ cancion: 'Flaca' }, { nube: nubeCon({ busca: [r('l', 'Canal', 'Flaca (lyrics)')] }) }))[0], 'l');
    });

    test('si la canción es tuya, no se busca', async () => {
        const nube = nubeCon();
        const b = await pon({ cancion: 'Tema 7' }, { nube });
        assert.equal(ids(b)[0], 'v7');
        assert.deepEqual(nube.pedido, []);
    });

    test('varios artistas: de los que tienes y de los que no', async () => {
        const nube = { buscar: async (t) => (t.startsWith('Blake') ? [r('b1', 'Blake', 'A'), r('b2', 'Blake', 'B')] : [r('i1', 'Izal', 'C')]), mezcla: async () => NUEVAS };
        const b = await pon({ artistas: ['Izal', 'Blake'] }, { nube });
        const quienes = b.canciones.map((s) => s.artist);
        assert.ok(quienes.includes('Izal') && quienes.includes('Blake'), quienes.join());
        assert.ok(!b.canciones[0].nube, 'empieza por una que suena ya');
    });

    test('un estilo pone delante una tuya que encaja', async () => {
        const nube = nubeCon({ estilo: [[r('l1', 'Leiva', 'Una'), ...NUEVAS]] });
        const b = await pon({ estilo: 'rock español' }, { nube });
        assert.equal(b.canciones[0].artist, 'Leiva');
        assert.ok(!b.canciones[0].nube);
        assert.ok(b.canciones.some((s) => s.nube));
    });

    test('más como la que suena, sin ella', async () => {
        const b = await pon({ accion: 'mas_como_esta' }, { suena: biblioteca[0], nube: nubeCon({ mezcla: [r('v0', 'Izal', 'Tema 0'), ...NUEVAS] }) });
        assert.ok(b.canciones.length >= 3 && !ids(b).includes('v0'));
        assert.equal(await pon({ accion: 'mas_como_esta' }), null);
    });

    test('sin conexión, lo que hay que buscar no sale', async () => {
        const yo = dj({ conNube: false });
        assert.equal(await pon({ estilo: 'jazz' }, { yo }), null);
        assert.equal(await pon({ cancion: 'Flaca' }, { yo }), null);
        assert.equal(await pon({ artistas: ['Calamaro'] }, { yo }), null);
    });
});

describe('lo que no se quiere oír', () => {
    test('un artista tuyo: solo él', async () => {
        const veto = await vetar(['Estopa'], dj(), nubeCon());
        assert.deepEqual([...veto.artistas], ['estopa']);
        assert.ok(!permitida(biblioteca[1], veto) && permitida(biblioteca[0], veto));
    });

    test('un estilo: los artistas que la nube da para él, y lo que lo lleve en el título', async () => {
        const veto = await vetar(['reguetón'], dj(), nubeCon({ busca: [r('q', 'Quevedo', 'Columbia')], estilo: [[r('m', 'Myke Towers', 'Lala')]] }));
        assert.ok(!permitida(r('1', 'Myke Towers', 'Otra'), veto));
        assert.ok(!permitida(r('2', 'Alguien', 'Reguetón viejo'), veto));
        assert.ok(permitida(biblioteca[0], veto));
    });

    test('se suma a lo que ya se había quitado', async () => {
        const yo = dj({ conNube: false, veto: { artistas: new Set(['izal']), palabras: ['izal'] } });
        assert.deepEqual([...(await vetar(['Leiva'], yo, nubeCon())).artistas].sort(), ['izal', 'leiva']);
    });
});

test('la energía elige la mitad que suena más suave o más fuerte; con pocas medidas, todas', () => {
    const lufs = (e) => conEnergia(biblioteca, e).map((s) => s.loudness.lufs);
    assert.ok(Math.max(...lufs('baja')) < Math.min(...lufs('alta')));
    assert.equal(conEnergia(biblioteca, 'igual'), biblioteca);
    assert.equal(conEnergia(biblioteca.slice(0, 4), 'alta').length, 4);
});

test('el consejo de descargar sale tres veces antes del límite del día, y bien separadas', () => {
    const salen = Array.from({ length: 60 }, (_, i) => [i, consejo(i)]).filter(([, c]) => c);
    assert.deepEqual(salen, [2, 7, 12, 17, 22, 27].map((n) => [n, 'consejo']));
    assert.equal(consejo(7, { laTienes: true }), 'consejo_nube');
});

/**
 * El DJ (plan 32): qué estilos hace con lo tuyo, cómo se turnan, qué entiende
 * de una petición y lo que dice de cada uno.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../../frontend/src/features/dj/bloques.js';
import { aspectoDe } from '../../frontend/src/features/dj/aspecto.js';
import { DJ_POR_DEFECTO, NUEVAS, sanearAjustesDj } from '../../frontend/src/features/dj/ajustes-dj.js';
import { PETICIONES } from '../../frontend/src/features/dj/peticiones.js';
import { TEXTOS_DJ, textoDj } from '../../frontend/src/features/dj/textos-dj.js';
import { leer } from './fuentes.mjs';

const DIA = 86_400_000;
const AHORA = new Date(2026, 11, 24, 17, 0).getTime();
const ARTISTAS = ['Rosalía', 'Izal', 'Estopa', 'Leiva', 'Los Suaves', 'Ana'];
const cancion = (i, extra = {}) => {
    const artist = ARTISTAS[i % ARTISTAS.length];
    return { videoId: `v${i}`, src: `idb://v${i}`, title: `${artist} - Tema ${i}`, artist, channel: artist, duration: 200, loudness: { lufs: -20 + i * 0.3 }, ...extra };
};
const biblioteca = Array.from({ length: 36 }, (_, i) => cancion(i));
const contadores = Object.fromEntries(biblioteca.slice(0, 30).map((s, i) => [s.videoId, { n: 2 + (i % 5), ultima: new Date(AHORA - (i % 3 === 0 ? 60 : 2) * DIA).toISOString() }]));
const escuchas = biblioteca.slice(0, 12).map((s, i) => ({ clave: s.videoId, t: AHORA - (i % 6) * DIA }));
const favoritas = new Set(['v0', 'v1', 'v2', 'v3', 'v8']);
const yo = (o = {}) => B.conocer({ biblioteca, contadores, escuchas, esFavorita: (s) => favoritas.has(s.videoId), ahora: AHORA, ...o });
const ids = (b) => b.canciones.map((s) => s.videoId);
const azar = () => 0.5;

describe('lo que sabe de tu música', () => {
    test('sin conexión solo cuenta lo descargado, y nunca lo que ya no está', () => {
        const mezclada = [cancion(0), cancion(1, { nube: true }), cancion(2, { unavailable: true })];
        assert.deepEqual(yo({ biblioteca: mezclada }).canciones.map((s) => s.videoId), ['v0', 'v1']);
        assert.deepEqual(yo({ biblioteca: mezclada, soloDescargadas: true }).canciones.map((s) => s.videoId), ['v0']);
    });

    test('las veces de esta semana son las del registro', () => {
        const a = yo().artistas.find((x) => x.nombre === 'Rosalía');
        assert.equal(a.semana, escuchas.filter((e) => Number(e.clave.slice(1)) % 6 === 0).length);
    });
});

describe('los estilos', () => {
    for (const tipo of ['hora', 'olvidadas', 'favoritas', 'fijas', 'estreno', 'tranquilo', 'cana', 'artista']) {
        test(`${tipo}: de 3 a 5 canciones, sin repetir`, () => {
            const b = B.bloqueDe(tipo, yo(), { azar });
            assert.ok(b, 'no sale');
            assert.ok(b.canciones.length >= B.MINIMO_BLOQUE && b.canciones.length <= B.POR_BLOQUE);
            assert.equal(new Set(ids(b)).size, b.canciones.length);
        });
    }

    test('cada uno lleva lo que promete', () => {
        const y = yo();
        assert.ok(B.bloqueDe('favoritas', y, { azar }).canciones.every((s) => favoritas.has(s.videoId)));
        assert.ok(B.bloqueDe('olvidadas', y, { azar }).canciones.every((s) => y.ultima(s) < AHORA - B.DIAS_OLVIDO * DIA));
        assert.ok(B.bloqueDe('estreno', y, { azar }).canciones.every((s) => y.veces(s) === 0));
        const lufs = (t) => B.bloqueDe(t, y, { azar }).canciones.map((s) => s.loudness.lufs);
        assert.ok(Math.max(...lufs('tranquilo')) < Math.min(...lufs('cana')));
        const o = B.bloqueDe('olvidadas', y, { azar });
        assert.equal(o.dato.dias, Math.floor((AHORA - y.ultima(o.canciones[0])) / DIA), 'los días que cuenta son los de la primera');
    });

    test('sin bastante para un estilo, no lo inventa', () => {
        const poca = B.conocer({ biblioteca: biblioteca.slice(0, 2), ahora: AHORA });
        for (const t of ['hora', 'olvidadas', 'favoritas', 'fijas', 'tranquilo']) assert.equal(B.bloqueDe(t, poca), null, t);
    });
});

describe('el turno', () => {
    test('doce seguidos: nunca dos iguales y nada se repite mientras haya de sobra', () => {
        const y = yo();
        let memoria = { sonadas: new Set(), artistasPuestos: new Set() };
        let turno = 0;
        let ultimo = null;
        const tipos = [];
        for (let i = 0; i < 12; i++) {
            const r = B.siguienteBloque(y, { turno, ...memoria, ultimo, azar });
            assert.ok(r.bloque?.canciones.length, `se queda sin música en el ${i}`);
            if (i < 4) assert.ok(ids(r.bloque).every((id) => !memoria.sonadas.has(id)));
            memoria = B.recordar(memoria, r.bloque);
            turno = r.turno;
            ultimo = r.bloque.tipo;
            tipos.push(`${ultimo}:${r.bloque.dato.clave ?? ''}`);
        }
        tipos.forEach((t, i) => assert.ok(i === 0 || t !== tipos[i - 1] || t.startsWith('mezcla'), tipos.join(' ')));
        assert.ok(new Set(tipos).size >= 6, tipos.join(' '));
    });

    test('con doce canciones sigue habiendo estilos: no acaba siempre en «De todo un poco»', () => {
        const pocas = yo({ biblioteca: biblioteca.slice(0, 12) });
        let memoria = { sonadas: new Set(), artistasPuestos: new Set() };
        let turno = 0;
        let ultimo = null;
        const tipos = [];
        for (let i = 0; i < 12; i++) {
            const r = B.siguienteBloque(pocas, { turno, ...memoria, ultimo, soloMias: true, azar });
            memoria = B.recordar(memoria, r.bloque, pocas.canciones.length);
            turno = r.turno;
            ultimo = r.bloque.tipo;
            tipos.push(ultimo);
        }
        assert.ok(tipos.filter((t) => t === 'mezcla').length <= 4, tipos.join(' '));
    });

    test('«Solo las mías» no pasa por descubrir', () => {
        for (let turno = 0; turno < B.TURNO.length; turno++) {
            assert.notEqual(B.siguienteBloque(yo(), { turno, soloMias: true, azar }).bloque.tipo, 'descubrir');
        }
    });

    test('con una sola canción pone esa, y sin ninguna lo dice', () => {
        assert.equal(B.siguienteBloque(B.conocer({ biblioteca: [cancion(0)], ahora: AHORA })).bloque.canciones.length, 1);
        assert.equal(B.siguienteBloque(B.conocer({})).bloque, null);
    });
});

describe('completar con la nube', () => {
    const mezcla = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}`, title: `Otro ${i} - Nueva ${i}`, channel: `Otro ${i}`, duration: 200 }));

    test('empieza por una tuya, que suena al momento, y las demás llegan de la nube', () => {
        const b = B.completarBloque(B.bloqueDe('artista', yo(), { azar }), [mezcla], { biblioteca });
        assert.equal(b.canciones.length, B.POR_BLOQUE);
        assert.ok(!b.canciones[0].nube);
        const nuevas = b.canciones.filter((s) => s.nube);
        assert.equal(nuevas.length, 3);
        assert.ok(nuevas.every((s) => s.src === `nube://${s.videoId}`));
    });

    test('descubrir no cuela las que ya tienes', () => {
        const b = B.completarBloque(B.bloqueDe('descubrir', yo(), { azar }), [[...biblioteca.slice(0, 5).map((s) => ({ id: s.videoId, title: s.title, channel: s.channel, duration: 200 })), ...mezcla]], { biblioteca });
        assert.ok(b.canciones.slice(1).every((s) => s.nube));
    });

    test('con «Ninguna», o si la nube no contesta, el estilo se queda con lo tuyo', () => {
        const b = B.bloqueDe('artista', yo(), { azar });
        assert.equal(B.completarBloque(b, [mezcla], { nuevas: 'ninguna' }), b);
        assert.equal(B.completarBloque(b, [[], []], {}), b);
    });
});

describe('las peticiones', () => {
    const y = yo();
    const casos = [
        ['ponme algo más tranquilo', { tipo: 'tranquilo' }],
        ['con más caña!', { tipo: 'cana' }],
        ['something calmer', { tipo: 'tranquilo' }],
        ['etwas neues', { tipo: 'descubrir' }],
        ['来点新歌', { tipo: 'descubrir' }],
        ['solo las mías', { tipo: 'soloMias' }],
        ['Quiero escuchar a ROSALIA', { tipo: 'artista', artista: 'rosalia' }],
        ['los suaves', { tipo: 'artista', artista: 'los suaves' }],
        ['para mañana', { tipo: 'busqueda', busqueda: 'para manana' }],
        ['ponme rock de los 90', { tipo: 'busqueda', busqueda: 'rock de los 90' }],
        ['new york', { tipo: 'busqueda', busqueda: 'new york' }],
    ];
    for (const [texto, esperado] of casos) test(`«${texto}»`, () => assert.deepEqual(B.entenderPeticion(texto, y), esperado));

    test('vacía o solo signos: nada', () => {
        assert.equal(B.entenderPeticion('  ¿? ', y), null);
    });

    test('los botones de un toque se entienden como lo que dicen', () => {
        for (const [tipo, texto] of Object.entries(PETICIONES)) assert.equal(B.entenderPeticion(texto, y).tipo, tipo);
    });
});

describe('lo que se ve y lo que dice', () => {
    test('en los seis idiomas, con las mismas claves, los mismos huecos y ninguna vacía', () => {
        assert.deepEqual(Object.keys(TEXTOS_DJ).sort(), ['de', 'en', 'es', 'fr', 'pt', 'zh']);
        const huecos = (t) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
        for (const [idioma, textos] of Object.entries(TEXTOS_DJ)) {
            assert.deepEqual(Object.keys(textos).sort(), Object.keys(TEXTOS_DJ.es).sort(), idioma);
            for (const [k, t] of Object.entries(textos)) {
                assert.ok(t.trim(), `${idioma}.${k}`);
                assert.deepEqual(huecos(t), huecos(TEXTOS_DJ.es[k]), `${idioma}.${k}`);
                assert.doesNotMatch(t, /servidor|server|serveur|服务器/i, `${idioma}.${k}`);
            }
        }
    });

    test('cada estilo tiene nombre, frase y una luz que existe en la hoja de estilos', () => {
        const luz = leer('frontend/src/features/dj/luz.css');
        for (const tipo of new Set([...B.TURNO, 'tranquilo', 'cana', 'mezcla', 'busqueda'])) {
            assert.ok(TEXTOS_DJ.es[`d_${tipo}`], tipo);
            const tramos = tipo === 'hora' ? ['manana', 'tarde', 'noche', 'madrugada'] : [null];
            for (const tramo of tramos) {
                const { forma, colores } = aspectoDe({ tipo, dato: { tramo, clave: 'izal', texto: 'x' } });
                assert.equal(colores.length, 3);
                assert.ok(luz.includes(`"${forma}"`), forma);
            }
        }
        assert.equal(textoDj('t_artista', { artista: 'Izal' }, 'es'), 'En la onda de Izal');
    });

    test('un ajuste guardado raro vuelve al de por defecto', () => {
        assert.deepEqual(sanearAjustesDj({ nuevas: 'todas' }), { ...DJ_POR_DEFECTO });
        assert.deepEqual(sanearAjustesDj(null), { ...DJ_POR_DEFECTO });
        for (const nuevas of NUEVAS) assert.deepEqual(sanearAjustesDj({ nuevas }), { nuevas });
    });
});

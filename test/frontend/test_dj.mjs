/**
 * El DJ (plan 32): qué estilos hace con lo tuyo, cómo se turnan, qué entiende
 * de una petición y lo que dice de cada uno.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../../frontend/src/features/dj/bloques.js';
import { aspectoDe } from '../../frontend/src/features/dj/aspecto.js';
import { DJ_POR_DEFECTO, NUEVAS, sanearAjustesDj } from '../../frontend/src/features/dj/ajustes-dj.js';
import { adelantar, nuevaRacha } from '../../frontend/src/features/dj/orden.js';
import { sacar } from '../../frontend/src/features/dj/dichos.js';
import { TEXTOS_DJ, textoDj } from '../../frontend/src/features/dj/textos-dj.js';
import { leer } from './fuentes.mjs';
import { app, plain } from './harness.mjs';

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
        for (const tipo of new Set([...B.TURNO, 'tranquilo', 'cana', 'mezcla', 'busqueda', 'cancion', 'comoEsta', 'tuyas', 'tuyasDe', 'tuyasSin'])) {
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
        for (const nuevas of NUEVAS) assert.deepEqual(sanearAjustesDj({ nuevas, voz: false }), { nuevas, voz: false });
    });
});

describe('pasar de canción', () => {
    test('tres «siguiente» en medio minuto cambian de estilo; despacio, no', () => {
        const r = nuevaRacha();
        assert.deepEqual([0, 5_000, 12_000].map(r), [false, false, true]);
        assert.deepEqual([13_000, 14_000].map(r), [false, false], 'tras cambiar, se empieza de cero');
        const lenta = nuevaRacha();
        assert.ok([0, 20_000, 40_000, 60_000, 80_000].map(lenta).every((x) => !x));
    });

    test('si la siguiente está en la nube, pasa delante una del mismo estilo que ya puede sonar, y nada más se mueve', () => {
        const s = (id, nube, estilo = 'a') => ({ id, nube, estilo });
        const mismo = (x, y) => x.estilo === y.estilo;
        const orden = (cola, i = 0) => { adelantar(cola, i, mismo); return cola.map((x) => x.id).join(''); };
        assert.equal(orden([s('0'), s('1', true), s('2', true), s('3'), s('4')]), '03124');
        assert.equal(orden([s('0'), s('1'), s('2', true), s('3')]), '0123', 'la siguiente ya puede sonar');
        assert.equal(orden([s('0'), s('1', true), s('2', false, 'b')]), '012', 'la del estilo que viene no se cuela');
        assert.equal(orden([s('0')]), '0');
    });
});

describe('que el DJ no se repita', async () => {
    const DICHOS = Object.fromEntries(await Promise.all(Object.keys(TEXTOS_DJ).map(async (i) => [i, (await import(`../../frontend/src/features/dj/dichos/${i}.js`)).default])));
    const cuantas = (idioma, ...claves) => claves.reduce((n, k) => n + (TEXTOS_DJ[idioma][k] ? 1 : 0) + (DICHOS[idioma][k]?.length ?? 0), 0);

    test('hay de sobra para cada momento, en los seis idiomas', () => {
        for (const i of Object.keys(TEXTOS_DJ)) {
            assert.equal(cuantas(i, 'd_saludo', 'd_saludo_manana', 'd_saludo_tarde', 'd_saludo_noche', 'd_saludo_madrugada'), 12, i);
            assert.equal(cuantas(i, 'saltos'), 18, i);
            assert.equal(cuantas(i, 'd_boton'), 8, i);
            for (const k of ['artista', 'artistaSemana', 'artistaSolo', 'hora', 'olvidadas', 'favoritas', 'fijas', 'estreno', 'descubrir', 'tranquilo', 'cana', 'mezcla']) assert.equal(cuantas(i, `d_${k}`), 5, `${i} ${k}`);
            assert.equal(cuantas(i, 'd_busqueda', 'd_cancion', 'd_comoEsta', 'd_tuyas', 'd_tuyasDe', 'd_tuyasSin'), 25, i);
            assert.equal(cuantas(i, 'consejo', 'consejo_nube'), 20, i);
        }
    });

    test('ninguna repetida ni vacía, sin huecos que nadie rellena, y caben en la voz', () => {
        const huecos = (t) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
        for (const [i, grupos] of Object.entries(DICHOS)) {
            assert.deepEqual(Object.keys(grupos), Object.keys(DICHOS.es), i);
            const todas = Object.entries(grupos).flatMap(([k, frases]) => frases.map((f) => [k, f]));
            assert.equal(new Set([...todas.map(([, f]) => f), ...Object.values(TEXTOS_DJ[i])]).size, todas.length + new Set(Object.values(TEXTOS_DJ[i])).size, `${i}: repetida`);
            for (const [k, f] of todas) {
                const deBase = huecos(TEXTOS_DJ.es[k] ?? TEXTOS_DJ.es.d_saludo);
                assert.ok(f.trim() && f.length <= 120, `${i}.${k}: ${f}`);
                assert.ok(huecos(f).every((h) => deBase.includes(h)), `${i}.${k}: ${f}`);
                // Lo que hace falta para entenderla no se pierde: a quién, o de dónde
                for (const h of ['nombre', 'donde', 'texto']) if (deBase.includes(h)) assert.ok(huecos(f).includes(h), `${i}.${k}: ${f}`);
                assert.doesNotMatch(f, /servidor|server|serveur|服务器/i);
            }
        }
    });

    test('no vuelve a una hasta haber dicho todas, y al dar la vuelta no repite la última', () => {
        let usadas = [];
        const salen = Array.from({ length: 12 }, () => { const r = sacar(6, usadas); usadas = r.usadas; return r.i; });
        assert.equal(new Set(salen.slice(0, 6)).size, 6);
        assert.notEqual(salen[6], salen[5]);
        assert.equal(sacar(1, [0]).i, 0);
        assert.ok([0, 1, 2].includes(sacar(3, ['x', 9, null]).i));
    });

    test('todas las formas llevan sus datos, también la primera', () => {
        const { fraseDeBloque } = app().api;
        for (let i = 0; i < 12; i++) {
            const b = { tipo: 'tuyas', dato: { fuente: 'lista', lista: 'Para el coche' }, canciones: [] };
            assert.match(fraseDeBloque(b), /Para el coche/);
            assert.equal(fraseDeBloque(b), fraseDeBloque(b), 'la misma cada vez que se pinta');
        }
    });

    test('saluda por el nombre de pila, si es un nombre', () => {
        const { nombreDePila } = app().api;
        assert.deepEqual(plain(['Dan Narita', ' María-José López', 'O’Neil', 'dan@correo.es', '', null, '1234'].map((n) => nombreDePila(n))), ['Dan', 'María-José', 'O’Neil', '', '', '', '']);
    });
});

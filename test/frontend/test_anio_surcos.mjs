/**
 * El año surco a surco y lo que se cuenta con él (plan 35).
 *
 * Todo lo de aquí es puro: se importa directamente. Lo que hay que ver (el
 * disco, los toques, la imagen) es el recorrido 50.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calcularResumen } from '../../frontend/src/features/wrapped/resumen.js';
import { fechaDeDia, leerSurcos, mesDeDia } from '../../frontend/src/features/wrapped/surcos.js';
import { anguloDeDia, diaEnPunto, giroPara, pintarDisco, radioDeDia } from '../../frontend/src/features/wrapped/disco.js';
import { ANIMALES, animalDe, CORTES, enEje } from '../../frontend/src/features/wrapped/animales.js';
import { partirTitular } from '../../frontend/src/features/wrapped/letras.js';
import { opcionesDelReto, PANTALLAS, pantallasDe, titularFinal } from '../../frontend/src/features/wrapped/pantallas.js';

const FIN = Date.UTC(2027, 0, 15);
const leer = (escuchas, extra) => leerSurcos(escuchas, { anio: 2026, zonaHoraria: 'Europe/Madrid', ahora: FIN, ...extra });

/** n escuchas de una canción, una cada `cada` días. */
function serie({ artista = 'Rosalia', cancion = 'Malamente', videoId = 'aaaaaaaaaaa', desde = '2026-01-02T12:00:00Z', n, cada = 1, segundos = 180 }) {
    const inicio = Date.parse(desde);
    return Array.from({ length: n }, (_, i) => ({ videoId, artista, cancion, t: inicio + i * cada * 86_400_000, segundos }));
}

const variado = () => [
    ...serie({ n: 40 }),
    ...serie({ artista: 'Kase.O', cancion: 'Mazas', videoId: 'ccccccccccc', desde: '2026-03-01T20:00:00Z', n: 30, cada: 2, segundos: 400 }),
    ...serie({ artista: 'Queen', cancion: 'Innuendo', videoId: 'ddddddddddd', desde: '2026-05-01T21:00:00Z', n: 12 }),
];

describe('los días', () => {
    test('cada escucha cae en su día local, también cerca de medianoche', () => {
        // Las 23:30 UTC del 31 de diciembre de 2025 ya son 2026 en Madrid
        const s = leer([{ videoId: 'aaaaaaaaaaa', artista: 'A', cancion: 'a', t: Date.UTC(2025, 11, 31, 23, 30), segundos: 60 }]);
        assert.equal(s.primera.dia, 0);
        assert.equal(s.primera.hora, 0);
        assert.equal(s.primera.minuto, 30);
        assert.equal(s.minutos[0], 1);
    });

    test('un año bisiesto tiene un día más', () => {
        assert.equal(leer([]).dias, 365);
        assert.equal(leerSurcos([], { anio: 2028, zonaHoraria: 'UTC', ahora: FIN }).dias, 366);
        assert.equal(mesDeDia(2028, 59), 1, 'el 29 de febrero');
        assert.equal(fechaDeDia(2026, 364).toISOString().slice(0, 10), '2026-12-31');
    });

    test('con el año en curso, el último día es hoy', () => {
        assert.equal(leer([], { ahora: Date.UTC(2026, 0, 10, 12) }).ultimo, 9);
        assert.equal(leer([]).ultimo, 364, 'y con el año acabado, el 31 de diciembre');
    });

    test('lo que no es del año o viene roto no cuenta', () => {
        const s = leer([null, {}, { t: 'x' }, ...serie({ desde: '2025-03-01T12:00:00Z', n: 3 }), ...serie({ n: 2 })]);
        assert.equal(s.diasConMusica, 2);
        assert.equal(leer(null).total, 0);
    });

    test('quien empezó en octubre no tiene un disco vacío: arranca en su primera semana', () => {
        const s = leer(serie({ desde: '2026-10-08T12:00:00Z', n: 20 }));
        assert.ok(s.desde > 270 && s.desde <= s.primera.dia);
        assert.equal((s.desde + s.desfase) % 7, 0, 'en lunes, para que las vueltas sigan siendo semanas');
    });
});

describe('las cuentas', () => {
    test('coinciden con las del resumen de siempre', () => {
        const escuchas = variado();
        const s = leer(escuchas);
        const r = calcularResumen(escuchas, { anio: 2026, zonaHoraria: 'Europe/Madrid' });
        assert.equal(Math.round(s.total), Math.round(r.minutos));
        assert.deepEqual(s.artistas.map((a) => a.artista), r.artistas.map((a) => a.artista));
        assert.deepEqual(s.canciones.map((c) => c.cancion), r.canciones.map((c) => c.cancion));
    });

    test('no depende del orden en que llegan las escuchas', () => {
        const uno = leer(variado());
        const otro = leer(variado().reverse());
        assert.deepEqual(uno, otro);
    });

    test('la carrera acumula, y necesita tres artistas y tres meses', () => {
        const { carrera } = leer(variado());
        for (const calle of carrera.acumulado) {
            assert.ok(calle.every((v, i) => i === 0 || v >= calle[i - 1]), 'nadie pierde minutos');
        }
        assert.equal(leer(serie({ n: 200 })).carrera, null, 'uno solo no corre');
    });

    test('el día del récord trae sus escuchas en orden', () => {
        const s = leer([...serie({ n: 5 }), ...serie({ desde: '2026-06-13T10:00:00Z', n: 1 }), ...serie({ desde: '2026-06-13T08:00:00Z', n: 1 })]);
        assert.equal(fechaDeDia(2026, s.record.dia).toISOString().slice(5, 10), '06-13');
        assert.deepEqual(s.record.escuchas.map((e) => e.hora), [10, 12], 'en hora de Madrid');
    });

    test('noche, fidelidad y fin de semana van de 0 a 100', () => {
        const noche = leer(serie({ desde: '2026-02-01T21:00:00Z', n: 30 }));
        assert.equal(noche.ejes.noche, 100);
        assert.equal(noche.ejes.fiel, 100);
        const nada = leer([]);
        assert.deepEqual(nada.ejes, { noche: 0, fiel: 0, finde: 0 });
        assert.equal(nada.atracon, null);
    });
});

describe('el disco', () => {
    const s = leer(variado());

    test('tocar un surco devuelve su día, aunque el disco esté girado', () => {
        for (const giro of [0, 1.3, -4]) {
            for (const d of [0, 6, 100, 250, 364]) {
                const a = anguloDeDia(s, d) + Math.PI / 7 + giro;
                const r = radioDeDia(s, d) * 300;
                assert.equal(diaEnPunto(s, { dx: Math.cos(a) * r, dy: Math.sin(a) * r, R: 300, giro }), d);
            }
        }
    });

    test('la etiqueta del centro y lo de fuera no son ningún día', () => {
        assert.equal(diaEnPunto(s, { dx: 5, dy: 5, R: 300, giro: 0 }), -1);
        assert.equal(diaEnPunto(s, { dx: 400, dy: 0, R: 300, giro: 0 }), -1);
    });

    test('giroPara deja el día mirando arriba', () => {
        const giro = giroPara(s, 40);
        const centro = (anguloDeDia(s, 40) + Math.PI / 7 + giro) % (2 * Math.PI);
        assert.ok(Math.abs(Math.sin(centro) + 1) < 1e-9);
    });

    test('se dibuja un trazo por día con música, y nada que no sea un número', () => {
        let trazos = 0;
        const numeros = [];
        const ctx = new Proxy({}, {
            get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 10 }) : (...a) => { if (k === 'arc') numeros.push(...a.slice(0, 5)); if (k === 'stroke') trazos++; }),
            set: (o, k, v) => { o[k] = v; return true; },
        });
        pintarDisco(ctx, s, { x: 0, y: 0, R: 100, etiqueta: '#fff' });
        assert.ok(trazos >= s.diasConMusica);
        assert.ok(numeros.every(Number.isFinite));
    });
});

describe('qué pantallas salen', () => {
    test('con un año variado, las diez y en orden', () => {
        const s = leer([...variado(), ...Array.from({ length: 6 }, (_, i) => ({ videoId: 'aaaaaaaaaaa', artista: 'Rosalia', cancion: 'Malamente', t: Date.UTC(2026, 5, 13, 8 + i), segundos: 900 }))]);
        assert.deepEqual(pantallasDe(s), Object.keys(PANTALLAS));
    });

    test('sin artistas ni títulos se quedan las que tienen algo que contar', () => {
        const s = leer(serie({ artista: '', cancion: '', n: 25 }));
        const ids = pantallasDe(s);
        for (const fuera of ['cancion', 'artista', 'carrera', 'primera', 'record']) assert.ok(!ids.includes(fuera), fuera);
        assert.equal(ids[0], 'abre');
        assert.equal(ids.at(-1), 'final');
    });

    test('el reto lleva la buena entre tres, y con un empate no hay reto', () => {
        const s = leer(variado());
        const opciones = opcionesDelReto(s);
        assert.equal(opciones.length, 3);
        assert.ok(opciones.includes(s.canciones[0]));
        assert.equal(opcionesDelReto(leer([...serie({ n: 3 }), ...serie({ cancion: 'Saoko', videoId: 'bbbbbbbbbbb', n: 3 }), ...serie({ cancion: 'Bizcochito', videoId: 'eeeeeeeeeee', n: 1 })])), null);
        assert.equal(opcionesDelReto(leer(serie({ n: 5 }))), null, 'con una sola canción tampoco');
    });

    test('un nombre de artista con barra no parte el titular por donde no es', () => {
        const h = { t: (_, v) => `${v.anio}|${v.artista ?? ''}` };
        const conBarra = titularFinal(h, { anio: 2026, artistas: [{ artista: 'A | B' }] });
        assert.equal(conBarra, '2026|A B');
        assert.equal(titularFinal(h, { anio: 2026, artistas: [] }), '2026|');
    });
});

describe('los animales', () => {
    test('hay uno para cada combinación, y todos distintos', () => {
        const vistos = new Set();
        for (const noche of [0, 100]) for (const fiel of [0, 100]) for (const finde of [0, 100]) vistos.add(animalDe({ noche, fiel, finde }));
        assert.equal(vistos.size, 8);
        assert.deepEqual([...vistos].sort(), Object.keys(ANIMALES).sort());
    });

    test('el corte cae en medio de la barra: el dibujo y el animal dicen lo mismo', () => {
        for (const corte of Object.values(CORTES)) {
            assert.equal(enEje(0, corte), 0);
            assert.equal(enEje(100, corte), 100);
            assert.equal(Math.round(enEje(corte, corte)), 50);
        }
    });
});

describe('partir titulares', () => {
    test('las barras mandan', () => assert.deepEqual(partirTitular('Tu 2026|ya tiene|disco'), ['Tu 2026', 'ya tiene', 'disco']));

    test('no se pierde ni una palabra', () => {
        for (const texto of ['Smells Like Teen Spirit', 'La canción más larga del mundo entero que alguien puso', 'Hola', '']) {
            assert.equal(partirTitular(texto).join(' '), texto);
        }
    });

    test('el chino, sin espacios, también se reparte', () => {
        const lineas = partirTitular('青花瓷与我的故事续集');
        assert.ok(lineas.length > 1);
        assert.equal(lineas.join(''), '青花瓷与我的故事续集');
    });
});

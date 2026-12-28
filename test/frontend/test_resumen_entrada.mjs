/**
 * Dónde y cuándo aparece «Tu año en la música» (planes 17 y 43).
 *
 * Las fechas son lo delicado: sale del 1 de diciembre al 6 de enero, y en enero
 * habla del año que acaba de terminar. Las funciones que lo deciden son puras y
 * reciben la fecha, así que se prueban sin tocar el reloj.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { app } from './harness.mjs';

// `entrada.js` importa la historia, y con ella el reproductor y la biblioteca,
// que tocan el DOM al cargarse: no se puede importar directamente en Node. Sus
// funciones de fechas son puras, pero salen del arnés.
const mundo = app();
const { ULTIMO_DIA, anioDelResumen, claveAvisado, enTemporada, hayBanda } = mundo.api;

/** Fecha local, que es con la que se decide (mes en 1-12 para que se lea). */
const dia = (anio, mes, d, hora = 12) => new Date(anio, mes - 1, d, hora);

describe('cuándo se enseña en Inicio', () => {
    test('todo diciembre, desde el primer minuto', () => {
        for (const d of [1, 15, 24, 31]) assert.equal(enTemporada(dia(2026, 12, d)), true, `día ${d}`);
        assert.equal(enTemporada(dia(2026, 12, 1, 0)), true);
        assert.equal(enTemporada(dia(2026, 11, 30, 23)), false);
    });

    test('en enero, hasta el 6 incluido', () => {
        assert.equal(ULTIMO_DIA, 6);
        for (const d of [1, 6]) assert.equal(enTemporada(dia(2027, 1, d, 23)), true, `día ${d}`);
        for (const d of [7, 31]) assert.equal(enTemporada(dia(2027, 1, d, 0)), false, `día ${d}`);
    });

    test('el resto del año, no', () => {
        for (const mes of [2, 3, 5, 7, 9, 11]) assert.equal(enTemporada(dia(2026, mes, 3)), false, `mes ${mes}`);
    });
});

describe('de qué año habla', () => {
    test('el que corre, menos en los primeros días de enero', () => {
        assert.equal(anioDelResumen(dia(2026, 5, 10)), 2026);
        assert.equal(anioDelResumen(dia(2026, 12, 31, 23)), 2026);
        assert.equal(anioDelResumen(dia(2027, 1, 1, 0)), 2026);
        assert.equal(anioDelResumen(dia(2027, 1, 6, 23)), 2026);
        assert.equal(anioDelResumen(dia(2027, 1, 7, 0)), 2027);
    });

    test('la ventana se apunta por año', () => {
        assert.equal(claveAvisado(2026), 'resumen_avisado_2026');
        assert.notEqual(claveAvisado(2026), claveAvisado(2027));
    });
});

describe('el hueco de la franja', () => {
    test('solo se guarda si el arranque anterior la enseñó, del mismo año y en temporada', () => {
        const { localStorage } = mundo;
        const antes = localStorage.getItem('ytdl_banda_anio');
        try {
            localStorage.removeItem('ytdl_banda_anio');
            assert.equal(hayBanda(dia(2026, 12, 28)), false);
            localStorage.setItem('ytdl_banda_anio', '2026');
            assert.equal(hayBanda(dia(2026, 12, 28)), true);
            assert.equal(hayBanda(dia(2027, 1, 3)), true);
            assert.equal(hayBanda(dia(2027, 1, 7)), false);
            assert.equal(hayBanda(dia(2027, 12, 1)), false, 'la del año pasado no vale');
        } finally {
            if (antes === null) localStorage.removeItem('ytdl_banda_anio'); else localStorage.setItem('ytdl_banda_anio', antes);
        }
    });
});

/**
 * Titulares que siempre caben (plan 35): cada línea se estira o se estrecha con
 * el ancho variable de la letra hasta llenar su hueco. Un nombre largo se parte
 * en líneas, nunca en puntos suspensivos.
 */

import { html } from '../../core/html.js';

export const FUENTE_ANIO = "Anybody, 'Plus Jakarta Sans', system-ui, sans-serif";
const SIN_ESPACIOS = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const INTERLINEA = 0.92;
/** Los anchos que entiende un lienzo, de más ancho a más estrecho. */
const ANCHOS = ['ultra-expanded', 'extra-expanded', 'expanded', 'semi-expanded', 'normal', 'semi-condensed', 'condensed', 'extra-condensed', 'ultra-condensed'];

/**
 * Un titular en líneas parecidas de largo. Las barras mandan; sin ellas, se
 * reparten las palabras (o los caracteres, si el idioma no pone espacios). Pura.
 */
export function partirTitular(texto, maximo = 5) {
    const limpio = String(texto ?? '').trim();
    if (limpio.includes('|')) return limpio.split('|').map((l) => l.trim()).filter(Boolean);
    const junto = !limpio.includes(' ') && SIN_ESPACIOS.test(limpio);
    const piezas = junto ? [...limpio] : limpio.split(/\s+/);
    const union = junto ? '' : ' ';
    let mejor = [limpio];
    let nota = Infinity;
    for (let n = 1; n <= Math.min(maximo, piezas.length); n++) {
        const objetivo = limpio.length / n;
        const lineas = [];
        let actual = '';
        for (const pieza of piezas) {
            const crecida = actual ? actual + union + pieza : pieza;
            if (actual && lineas.length < n - 1 && Math.abs(crecida.length - objetivo) > Math.abs(actual.length - objetivo)) {
                lineas.push(actual);
                actual = pieza;
            } else actual = crecida;
        }
        lineas.push(actual);
        const larga = Math.max(...lineas.map((l) => l.length));
        const estaNota = Math.abs(larga - (junto ? 5 : 9)) + lineas.length * 0.4;
        if (estaNota < nota) { nota = estaNota; mejor = lineas; }
    }
    return mejor;
}

/** Un titular para `encajarTitulares`. `alto`: lo más que puede ocupar, en px. */
export const titular = (texto, alto, id = '') => html`<h2 class="anio-titular" id="${id}" data-titular="${texto}" data-alto="${Math.round(alto)}"></h2>`;

/** Estira cada línea de un titular ya puesto en la página hasta el ancho del suyo. */
export function encajarTitular(nodo) {
    const ancho = nodo.clientWidth;
    const lineas = partirTitular(nodo.dataset.titular);
    if (!ancho || !lineas[0]) return;
    nodo.setAttribute('aria-label', lineas.join(' '));
    nodo.innerHTML = html`${lineas.map((l) => html`<span aria-hidden="true">${l}</span>`)}`.toString();
    const cuerpo = Math.min(ancho * 0.3, Number(nodo.dataset.alto) / lineas.length / INTERLINEA);
    for (const linea of nodo.children) {
        linea.style.fontSize = `${cuerpo}px`;
        let [min, max] = [50, 150];
        for (let i = 0; i < 7; i++) {
            const medio = (min + max) / 2;
            linea.style.fontStretch = `${medio}%`;
            if (linea.offsetWidth > ancho) max = medio; else min = medio;
        }
        linea.style.fontStretch = `${min}%`;
        // Ni estrechada del todo cabe: se hace más pequeña
        if (linea.offsetWidth > ancho) linea.style.fontSize = `${(cuerpo * ancho) / linea.offsetWidth}px`;
    }
}

/**
 * Lo mismo en un lienzo, para la imagen. Escribe desde (x, y), que es la
 * esquina de arriba, y devuelve dónde acaba.
 */
export function escribirTitular(ctx, texto, { x, y, ancho, alto, peso = 850 }) {
    const lineas = partirTitular(texto);
    const cuerpo = Math.min(ancho * 0.3, alto / lineas.length / INTERLINEA);
    ctx.textAlign = 'left';
    let base = y;
    for (const linea of lineas) {
        let medida = 0;
        for (const estirado of ANCHOS) {
            ctx.font = `${peso} ${estirado} ${cuerpo}px ${FUENTE_ANIO}`;
            medida = ctx.measureText(linea).width;
            if (medida <= ancho) break;
        }
        const escala = medida > ancho ? ancho / medida : 1;
        ctx.save();
        ctx.translate(x, base + cuerpo * 0.8);
        ctx.scale(escala, escala);
        ctx.fillText(linea, 0, 0);
        ctx.restore();
        base += cuerpo * INTERLINEA;
    }
    return base;
}

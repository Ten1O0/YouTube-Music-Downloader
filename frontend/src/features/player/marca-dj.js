/**
 * La marca del DJ en el reproductor (plan 37): su logo sobre la carátula y en la
 * barra cuando la canción la pone él, y no una lista o la biblioteca. Al tocarla
 * en la pantalla completa se vuelve al DJ.
 */

import { LOGO_DJ } from '../dj/logo.js';
import { marcaDelDj } from './dj-puente.js';

/** Pone o quita la marca. Devuelve true si la canción es del DJ. */
export function pintarMarcaDj(song) {
    const marca = marcaDelDj(song);
    document.querySelectorAll('[data-marca-dj]').forEach((el) => {
        el.hidden = !marca;
        if (!marca) return;
        if (!el.querySelector('.logo-dj')) el.insertAdjacentHTML('afterbegin', LOGO_DJ.toString());
        marca.colores.forEach((c, i) => el.style.setProperty(`--dj-${i + 1}`, c));
    });
    return Boolean(marca);
}

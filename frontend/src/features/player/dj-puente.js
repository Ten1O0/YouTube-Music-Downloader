/**
 * El puente del DJ (plan 32): lo que el reproductor, la hoja de la cola y la
 * nube necesitan saber de él, sin cargarlo. Con el DJ apagado contesta «nada».
 *
 *     salto()               se ha pulsado «siguiente»; true si el DJ se encarga él
 *     adelantar(cola, i)    ordena lo que queda para que la siguiente pueda sonar ya
 *     sorpresa()            lo que se dice en vez de enseñar lo que viene
 *     marca(song)           { colores } si esa canción la pone el DJ; si no, null
 */

let dj = null;

export const conectarDj = (d) => { dj = d; };
export const djPuesto = () => Boolean(dj);
export const saltoEnDj = () => dj?.salto() ?? false;
export const adelantarEnDj = (cola, indice) => dj?.adelantar(cola, indice);
export const sorpresaDelDj = () => dj?.sorpresa() ?? null;
export const marcaDelDj = (song) => dj?.marca(song) ?? null;

/** ¿Se está preparando una de la nube que ya es la actual, con la de antes sonando todavía? (nube/escuchar.js) */
export const esperandoNube = () => document.documentElement?.hasAttribute?.('data-preparando-nube') ?? false;

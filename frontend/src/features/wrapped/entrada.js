/**
 * Dónde aparece «Tu año en la música» (planes 17 y 43).
 *
 * - **Del 1 de diciembre al 6 de enero:** una franja en Inicio, entre los accesos
 *   de arriba y el DJ. El año del estreno, además, una ventana que sale una vez.
 * - **Siempre:** desde «Tus datos», como «Tu año hasta ahora».
 *
 * En los primeros días de enero el año del que se habla sigue siendo el que acaba
 * de terminar: el nuevo todavía no tiene nada que contar.
 *
 * Las fechas se deciden con funciones puras sobre una fecha que se puede pasar,
 * para poder probar los límites sin tocar el reloj del sistema.
 */

import { traducirCon } from '../../i18n/language-manager.js';

/** La historia y el resumen se cargan al abrirla (plan 19, T11): casi nunca se abren. */
export const cargarHistoria = () => import('./historia.js');

/** Último día de enero en que se enseña el año que acaba de terminar. */
export const ULTIMO_DIA = 6;

const ENERO = 0;
const DICIEMBRE = 11;
const enReyes = (fecha) => fecha.getMonth() === ENERO && fecha.getDate() <= ULTIMO_DIA;

/** true si toca enseñarlo en Inicio. Se mira en la fecha local. */
export const enTemporada = (fecha = new Date()) => fecha.getMonth() === DICIEMBRE || enReyes(fecha);

/** El año del que se habla: el que corre o, hasta el 6 de enero, el que acaba de terminar. */
export const anioDelResumen = (fecha = new Date()) => fecha.getFullYear() - (enReyes(fecha) ? 1 : 0);

/** Si el último arranque la enseñó, su sitio se guarda desde el primer momento: nada se mueve al llegar. */
export const CLAVE_BANDA = 'ytdl_banda_anio';

let invitacion = null;

const abrir = (anio, listo) => cargarHistoria()
    .then(({ HistoriaModule }) => HistoriaModule.abrir(anio, listo))
    .catch((e) => console.warn('[Resumen] No se pudo abrir:', e));

/** ¿Hay que dejarle sitio a la franja al pintar Inicio? */
export function hayBanda(fecha = new Date()) {
    if (!enTemporada(fecha)) return false;
    try {
        return localStorage.getItem(CLAVE_BANDA) === String(anioDelResumen(fecha));
    } catch {
        return false;
    }
}

/** Inicio se ha vuelto a pintar: la franja, a su sitio. */
export const colocarBanda = () => invitacion?.ponerBanda();

/** Engancha las entradas. Se llama una vez al arrancar. */
export async function initEntradaResumen(fecha = new Date()) {
    const anio = anioDelResumen(fecha);
    // En «Tus datos» (plan 23, T5: salía «Tu {anio} en música»)
    traducirCon(document.getElementById('dataWrappedTitle'), 'wrapped_card_title', { anio });
    document.getElementById('wrappedOpenBtn')?.addEventListener('click', () => abrir(anioDelResumen()));

    if (!enTemporada(fecha)) return;
    try {
        invitacion = await import('./invitacion.js');
        await invitacion.invitar({ anio, abrir });
    } catch (e) {
        document.getElementById('anioBanda')?.remove();   // sin ella, tampoco su hueco vacío
        throw e;
    }
}

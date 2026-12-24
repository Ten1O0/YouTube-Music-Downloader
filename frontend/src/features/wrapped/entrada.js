/**
 * Dónde aparece «Tu año en música» (plan 17, T6).
 *
 * - **Del 1 al 23 de diciembre:** una tarjeta en Inicio, «Tu 2026 en música».
 *   En Navidad se retira sola: ya la ha visto quien quería (2026-12-24).
 * - **El resto del año:** desde «Tus datos», como «Tu año hasta ahora».
 * - La tarjeta se puede cerrar y no vuelve hasta el año siguiente.
 *
 * Las fechas se deciden con funciones puras sobre una fecha que se puede pasar,
 * para poder probar los límites sin tocar el reloj del sistema.
 */

import { StorageModule } from '../../core/storage.js';
import { traducirCon } from '../../i18n/language-manager.js';

/** La historia y el resumen se cargan al abrirla (plan 19, T11): casi nunca se abren. */
export const cargarHistoria = () => import('./historia.js');

/** Último día de diciembre en que la tarjeta sale en Inicio. */
export const ULTIMO_DIA = 23;

const DICIEMBRE = 11;

/** true si toca enseñar la tarjeta en Inicio. Se mira en la fecha local. */
export function tarjetaVisible(fecha = new Date()) {
    return fecha.getMonth() === DICIEMBRE && fecha.getDate() <= ULTIMO_DIA;
}

/** El año en curso: el de la tarjeta (solo sale en diciembre) y el de «hasta ahora». */
export const anioEnCurso = (fecha = new Date()) => fecha.getFullYear();

/** La clave del descarte, por año: cerrarla un año no la calla para siempre. */
export const claveDescarte = (anio) => `resumen_descartado_${anio}`;

const $ = (id) => document.getElementById(id);

async function estaDescartada(anio) {
    try {
        return (await StorageModule.get(claveDescarte(anio))) === true;
    } catch {
        return false;   // sin almacenamiento, mejor enseñarla que esconderla
    }
}

async function descartar(anio) {
    try {
        await StorageModule.set(claveDescarte(anio), true);
    } catch { /* si no se puede guardar, volverá a salir: no es grave */ }
}

/**
 * Decide si la tarjeta se enseña y con qué año.
 * Pura salvo la consulta del descarte, que se le pasa.
 */
export async function estadoTarjeta(fecha = new Date(), { yaDescartada = estaDescartada } = {}) {
    if (!tarjetaVisible(fecha)) return { visible: false, anio: null };
    const anio = anioEnCurso(fecha);
    if (await yaDescartada(anio)) return { visible: false, anio };
    return { visible: true, anio };
}

/** Pinta la tarjeta con el año que toque, o la esconde. */
async function refrescarTarjeta(fecha = new Date()) {
    const tarjeta = $('wrappedCard');
    if (!tarjeta) return null;
    const { visible, anio } = await estadoTarjeta(fecha);
    tarjeta.classList.toggle('hidden', !visible);
    if (!visible) return null;
    traducirCon($('wrappedCardTitle'), 'wrapped_card_title', { anio });
    return anio;
}

/**
 * Engancha las dos entradas. Se llama una vez al arrancar.
 * Devuelve el año de la tarjeta si se ha enseñado, para los tests.
 */
export async function initEntradaResumen(fecha = new Date()) {
    // En «Tus datos», el año en curso (plan 23, T5: salía «Tu {anio} en música»)
    traducirCon($('dataWrappedTitle'), 'wrapped_card_title', { anio: anioEnCurso(fecha) });
    const anioTarjeta = await refrescarTarjeta(fecha);

    const abrir = (anio) => cargarHistoria()
        .then(({ HistoriaModule }) => HistoriaModule.abrir(anio))
        .catch((e) => console.warn('[Resumen] No se pudo abrir:', e));

    $('wrappedCardOpen')?.addEventListener('click', () => abrir(anioEnCurso(fecha)));

    $('wrappedCardDismiss')?.addEventListener('click', async () => {
        const anio = anioEnCurso(fecha);
        await descartar(anio);
        $('wrappedCard')?.classList.add('hidden');
    });

    // La entrada del resto del año: siempre el año en curso, «hasta ahora».
    // Vive en Ajustes → Tus datos (plan 31)
    $('wrappedOpenBtn')?.addEventListener('click', () => abrir(anioEnCurso(fecha)));

    return anioTarjeta;
}

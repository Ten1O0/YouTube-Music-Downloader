/**
 * Lo que va y viene del servidor para entender al usuario (plan 32, fase 2):
 *
 * - `preguntar`: la ficha del modelo para lo que las reglas no han sabido leer.
 *   Si no contesta a tiempo o no hay modelo, null, y no se le vuelve a preguntar
 *   en un rato: el DJ sigue con las reglas.
 * - `anotar`: cómo fue cada petición escrita o hablada, para revisar qué se
 *   entiende mal. Espera un minuto a ver si se pide otra cosa, que suele querer
 *   decir que no era eso. Sin cuenta ni dispositivo.
 */

import { apiBase } from '../../config/env.js';

const ESPERA_MS = 10_000;
const DESCANSO_MS = 5 * 60_000;
const MIRAR_MS = 60_000;

let sinModeloHasta = 0;
let pendiente = null;

const enviar = (ruta, datos, opciones = {}) => fetch(`${apiBase()}${ruta}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos), ...opciones,
});

export async function preguntar({ pregunta, pistas }) {
    if (Date.now() < sinModeloHasta) return null;
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), ESPERA_MS);
    try {
        const res = await enviar('/api/dj/entender', { texto: pregunta, pistas }, { signal: corte.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()).ficha ?? null;
    } catch (err) {
        console.warn('[DJ] sin modelo:', err.message);
        sinModeloHasta = Date.now() + DESCANSO_MS;
        return null;
    } finally {
        clearTimeout(reloj);
    }
}

/** Cierra la petición que se estaba mirando. `despues`: siguio, pidio_otra u otro_estilo. */
export function cerrarAnotacion(despues = 'siguio') {
    if (!pendiente) return;
    const { datos, reloj } = pendiente;
    pendiente = null;
    clearTimeout(reloj);
    // keepalive: llega aunque se cierre la app. Si falla, no pasa nada
    enviar('/api/dj/registro', { ...datos, despues }, { keepalive: true }).catch(() => {});
}

/** `datos`: { texto, origen, via, plan, resultado }. */
export function anotar(datos) {
    cerrarAnotacion('pidio_otra');
    pendiente = { datos, reloj: setTimeout(cerrarAnotacion, MIRAR_MS) };
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') cerrarAnotacion(); });

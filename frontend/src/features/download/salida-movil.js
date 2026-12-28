/**
 * Las descargas de la app de Android salen a YouTube por la conexión del móvil
 * (plan 41): así no dependen de una sola conexión, que YouTube bloquea. Si no se
 * puede, la descarga sale por donde siempre y no se nota.
 *
 * El enlace se abre con la primera descarga, lo comparten las que coincidan y se
 * cierra poco después de la última. Solo se carga en la app.
 */

import { apiBase } from '../../config/env.js';
import { StorageModule } from '../../core/storage.js';

const CLAVE = 'salida_movil';
/** wifi: donde no se pagan los datos. siempre: también con datos móviles. no: como en la web. */
export const MODOS_SALIDA = ['wifi', 'siempre', 'no'];
/** De fábrica, siempre: es la salida que YouTube no bloquea. Quien ya eligió otra la conserva. */
const DE_FABRICA = 'siempre';
const ESPERA_MS = 6000;
const CERRAR_TRAS_MS = 45_000;

let abierta = null;     // la ficha del enlace abierto
let abriendo = null;
let usos = 0;
let reloj = 0;
let atento = false;

const nativo = () => globalThis.Capacitor?.Plugins?.Salida;
/** Una APK anterior no la tiene: ni se enseña el ajuste. */
export const haySalidaMovil = () => Boolean(globalThis.Capacitor?.isPluginAvailable?.('Salida'));

/** Si además la nube la tiene encendida. Sin respuesta, no. */
export async function salidaEncendida() {
    if (!haySalidaMovil()) return false;
    try {
        const res = await fetch(`${apiBase()}/api/salida`, { signal: AbortSignal.timeout?.(ESPERA_MS) });
        return res.ok && (await res.json()).activa === true;
    } catch { return false; }
}

export async function modoDeSalida() {
    const m = await StorageModule.get(CLAVE).catch(() => null);
    return MODOS_SALIDA.includes(m) ? m : DE_FABRICA;
}

export async function cambiarModoDeSalida(modo) {
    await StorageModule.set(CLAVE, MODOS_SALIDA.includes(modo) ? modo : DE_FABRICA);
    if (abierta && modo !== 'siempre') cerrar();
}

function cerrar() {
    clearTimeout(reloj);
    abierta = null;
    nativo()?.cerrar().catch(() => {});
}

async function abrir() {
    const modo = await modoDeSalida();
    if (modo === 'no') return null;
    const corte = AbortSignal.timeout?.(ESPERA_MS);
    const res = await fetch(`${apiBase()}/api/salida/ficha`, { method: 'POST', signal: corte });
    if (!res.ok) return null;
    const { ficha } = await res.json();
    if (!atento) {
        atento = true;
        nativo().addListener('cerrada', () => { abierta = null; });
    }
    let tarde;
    try {
        await Promise.race([
            nativo().abrir({ ficha, datosMoviles: modo === 'siempre', url: `${apiBase().replace(/^http/, 'ws')}/api/salida/enlace` }),
            new Promise((_, no) => { tarde = setTimeout(() => no(new Error('tarda')), ESPERA_MS); }),
        ]);
        abierta = ficha;
        return ficha;
    } catch (err) {
        nativo().cerrar().catch(() => {});
        throw err;
    } finally {
        clearTimeout(tarde);
    }
}

/**
 * Lo que hay que mandar con la descarga para que salga por este móvil, o `{}` si
 * no se puede. Quien la pide llama a `soltarSalida` al terminar, siempre.
 */
export async function pedirSalida() {
    usos++;
    clearTimeout(reloj);
    if (abierta) return { salida: abierta };
    if (!haySalidaMovil()) return {};
    abriendo ??= abrir().finally(() => { abriendo = null; });
    const ficha = await abriendo.catch((err) => { console.info('[Salida] por donde siempre:', err?.code || err?.message); return null; });
    return ficha ? { salida: ficha } : {};
}

export function soltarSalida() {
    usos = Math.max(0, usos - 1);
    clearTimeout(reloj);
    if (!usos && abierta) reloj = setTimeout(cerrar, CERRAR_TRAS_MS);
}

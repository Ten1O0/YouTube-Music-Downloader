/**
 * Lo que se elige del DJ en Ajustes → DJ y radio (plan 32): cuántas canciones
 * que no tienes puede poner y si habla. De este dispositivo, como los ajustes de la radio.
 */

import { StorageModule } from '../../core/storage.js';

const CLAVE = 'dj_ajustes';
export const NUEVAS = ['ninguna', 'alguna', 'muchas'];
export const DJ_POR_DEFECTO = Object.freeze({ nuevas: 'alguna', voz: true });

/** Lo guardado, saneado: un valor raro vuelve al de por defecto. Pura. */
export const sanearAjustesDj = (g) => ({
    nuevas: NUEVAS.includes(g?.nuevas) ? g.nuevas : DJ_POR_DEFECTO.nuevas,
    voz: typeof g?.voz === 'boolean' ? g.voz : DJ_POR_DEFECTO.voz,
});

export async function leerAjustesDj() {
    return sanearAjustesDj(await StorageModule.get(CLAVE).catch(() => null));
}

export async function cambiarAjustesDj(cambios) {
    const nuevos = sanearAjustesDj({ ...(await leerAjustesDj()), ...cambios });
    await StorageModule.set(CLAVE, nuevos).catch(() => {});
    document.dispatchEvent(new CustomEvent('dj-ajustes', { detail: nuevos }));
    return nuevos;
}

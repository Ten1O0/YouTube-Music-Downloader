/**
 * Si cabe lo que falta por descargar (plan 38): junto a «Descargar las que
 * faltan», lo que ocuparán y el espacio libre del móvil.
 *
 * El libre exacto solo lo da la APK (EspacioPlugin.java). El navegador da un
 * cupo para la web, que no es el espacio del disco: ahí no se escribe, y solo
 * se usa para avisar si no van a caber.
 */

import { isNative } from '../../config/env.js';
import { pesoDeVarias, textoPeso } from '../../core/peso.js';
import { i18n } from '../../i18n/language-manager.js';
import { selectedAudioFormat } from '../download/download.js';
import { avisoDeEspacio } from './aviso-espacio.js';

async function espacioLibre() {
    try {
        if (isNative()) return (await globalThis.Capacitor.Plugins.Espacio.libre()).bytes;
        const { quota, usage } = await navigator.storage.estimate();
        return quota - usage;
    } catch {
        return NaN;   // una APK anterior, o un navegador que no lo dice
    }
}

/** Escribe en `peso` lo que ocuparán y en `linea` si caben. */
export async function pintarPeso({ peso, linea }, canciones) {
    const bytes = canciones.length ? pesoDeVarias(canciones, selectedAudioFormat()) : 0;
    if (peso) peso.textContent = textoPeso(bytes);
    if (!linea) return;
    const { texto, noCabe } = avisoDeEspacio(bytes, await espacioLibre(), { exacto: isNative(), idioma: i18n.currentLang });
    linea.textContent = texto;
    linea.hidden = !texto;
    linea.classList.toggle('no-cabe', noCabe);
}

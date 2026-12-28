/**
 * Lo que se dice del espacio libre (plan 38), en los seis idiomas. Puro: lo pinta espacio.js.
 */

import { textoBytes } from '../../core/peso.js';

export const TEXTOS_ESPACIO = {
    es: { libres: 'Te quedan {libre} libres', noCaben: 'No caben: te quedan {libre} libres' },
    en: { libres: 'You have {libre} free', noCaben: "They won't fit: you have {libre} free" },
    fr: { libres: 'Il te reste {libre} libres', noCaben: 'Pas assez de place : il te reste {libre} libres' },
    de: { libres: 'Du hast noch {libre} frei', noCaben: 'Zu wenig Platz: Du hast noch {libre} frei' },
    pt: { libres: 'Tens {libre} livres', noCaben: 'Não cabem: tens {libre} livres' },
    zh: { libres: '剩余可用空间 {libre}', noCaben: '空间不足：剩余 {libre}' },
};

/** Lo que se escribe bajo el botón: { texto, noCabe }. Sin saber el espacio, nada. Pura. */
export function avisoDeEspacio(bytes, libre, { exacto = true, idioma = 'es' } = {}) {
    if (!Number.isFinite(libre) || !bytes) return { texto: '', noCabe: false };
    const noCabe = bytes > libre;
    const textos = TEXTOS_ESPACIO[idioma] ?? TEXTOS_ESPACIO.es;
    if (!noCabe && !exacto) return { texto: '', noCabe };
    return { texto: textos[noCabe ? 'noCaben' : 'libres'].replace('{libre}', textoBytes(Math.max(libre, 1), idioma)), noCabe };
}

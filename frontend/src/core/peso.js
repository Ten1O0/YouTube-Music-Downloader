/**
 * Cuánto ocupará una canción al descargarla (plan 38), sin preguntar a nadie:
 * de su duración y del formato elegido. Medido con 19 descargas reales: el
 * audio, unos 16 KB por segundo, y cerca de 1 MB de la carátula que lleva
 * dentro, que es lo que más varía. Por eso se redondea y se escribe con «~».
 */

import { i18n } from '../i18n/language-manager.js';
import { segundosDe } from './duracion.js';

const BYTES_POR_SEGUNDO = { m4a: 16_200, mp3: 23_750 };
const CARATULA = 950_000;
/** Las que no se sabe cuánto duran cuentan como una normal: decir menos sería peor. */
const SEGUNDOS_NORMALES = 220;

const pesoDe = (segundos, formato) => segundos * (BYTES_POR_SEGUNDO[formato] ?? BYTES_POR_SEGUNDO.m4a) + CARATULA;

/** Bytes de una canción. Pura. */
export const pesoDeCancion = (song, formato) => pesoDe(segundosDe(song) || SEGUNDOS_NORMALES, formato);

/** Bytes de varias. Pura. */
export const pesoDeVarias = (canciones, formato) =>
    (canciones ?? []).reduce((n, s) => n + pesoDeCancion(s, formato), 0);

/** «5 MB», «2,1 GB». Vacío si no hay nada. Como lo cuenta Android: 1 MB son 1.000.000 de bytes. */
export function textoBytes(bytes, idioma = i18n.currentLang) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    const enGB = bytes >= 999.5e6;
    const n = new Intl.NumberFormat(idioma, { maximumFractionDigits: enGB ? 1 : 0 })
        .format(enGB ? bytes / 1e9 : Math.max(1, bytes / 1e6));
    return `${n} ${enGB ? 'GB' : 'MB'}`;
}

/** Lo mismo, como lo estimado: «~5 MB». */
export const textoPeso = (bytes, idioma) => (bytes > 0 ? `~${textoBytes(bytes, idioma)}` : '');

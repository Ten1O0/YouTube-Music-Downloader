/**
 * Cuándo toca enseñar el aviso de cambio de dirección (ui/aviso-dominio.js).
 * Aparte, sin DOM ni CSS, para poder probarlo.
 */

export const DIRECCION_NUEVA = 'https://music.dannarita.com/';
export const CLAVE_CERRADO = 'aviso-dominio-cerrado';
/** Tras «Más tarde», 3 días sin volver a molestar. */
export const SILENCIO_MS = 3 * 24 * 60 * 60 * 1000;

/** ¿Es la dirección antigua? (`music.dannarita.es`, y cualquier subdominio de `dannarita.es`). */
export function esDireccionAntigua(hostname) {
    return /(^|\.)dannarita\.es$/i.test(String(hostname ?? ''));
}

/** Si toca enseñar el aviso: web, dirección antigua y no silenciado hace poco. */
export function debeMostrarse({ hostname, nativa = false, cerradoEn = null, ahora = Date.now() }) {
    if (nativa || !esDireccionAntigua(hostname)) return false;
    const cierre = Number(cerradoEn);
    return !(Number.isFinite(cierre) && cierre > 0 && ahora - cierre < SILENCIO_MS);
}

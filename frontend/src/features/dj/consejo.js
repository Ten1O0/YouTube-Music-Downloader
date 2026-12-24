/**
 * Lo que el DJ recuerda de vez en cuando (plan 32): que una canción que suena
 * desde la nube se puede descargar y quedártela. Es de lo que va la app.
 *
 * Pocas veces: con la segunda canción de la nube y, después, cada ocho; tres en
 * total cada vez que se enciende. Pura.
 */

const PRIMERA = 2;
const CADA = 8;
const MAXIMO = 3;

/** `n`: cuántas canciones de la nube han sonado con este DJ. Devuelve la clave del consejo, o null. */
export function consejo(n, { laTienes = false } = {}) {
    const vez = (n - PRIMERA) / CADA;
    if (vez < 0 || !Number.isInteger(vez) || vez >= MAXIMO) return null;
    // La que ya es tuya, pero solo en la nube, tiene otra gracia: sonar sin conexión
    return laTienes ? 'consejo_nube' : `consejo_${vez + 1}`;
}

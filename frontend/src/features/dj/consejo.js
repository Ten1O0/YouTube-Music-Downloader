/**
 * Lo que el DJ recuerda de vez en cuando (plan 32): que una canción que suena
 * desde la nube se puede descargar y quedártela. Es de lo que va la app.
 *
 * Con la segunda canción de la nube y, después, cada cinco: antes de llegar al
 * límite del día (plan 36) lo ha dicho tres veces. Pura.
 */

const PRIMERA = 2;
const CADA = 5;
const MAXIMO = 6;

/** `n`: cuántas canciones de la nube han sonado con este DJ. Devuelve la clave de la frase, o null. */
export function consejo(n, { laTienes = false } = {}) {
    const vez = (n - PRIMERA) / CADA;
    if (vez < 0 || !Number.isInteger(vez) || vez >= MAXIMO) return null;
    // La que ya es tuya, pero solo en la nube, tiene otra gracia: sonar sin conexión
    return laTienes ? 'consejo_nube' : 'consejo';
}

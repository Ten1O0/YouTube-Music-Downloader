/**
 * Pasar de canción con el DJ (plan 32): cuándo tantos saltos quieren decir «esto
 * no» y cuál puede sonar ya. Puras, sin DOM.
 */

/** Tres «siguiente» en medio minuto: no es una canción, es el estilo. */
export const SALTOS = 3;
export const EN_MS = 30_000;

/** Cuenta saltos: devuelve una función que dice, con cada uno, si toca cambiar de estilo (y vuelve a empezar). */
export function nuevaRacha({ saltos = SALTOS, en = EN_MS } = {}) {
    let cuando = [];
    return (ahora) => {
        cuando = [...cuando.filter((t) => ahora - t < en), ahora];
        if (cuando.length < saltos) return false;
        cuando = [];
        return true;
    };
}

/**
 * Si la siguiente aún está en la nube y del mismo estilo hay otra que ya puede
 * sonar, pasa delante. Las demás conservan su orden. Cambia `cola`.
 */
export function adelantar(cola, indice, delMismoEstilo = () => true) {
    const siguiente = cola[indice + 1];
    if (!siguiente?.nube) return;
    const i = cola.findIndex((s, k) => k > indice + 1 && !s.nube && delMismoEstilo(s, siguiente));
    if (i > 0) cola.splice(indice + 1, 0, ...cola.splice(i, 1));
}

/**
 * Por dónde va una descarga, para enseñarlo (plan 40). Puro: sin DOM.
 *
 * Antes, una canción suelta decía 50 % desde el principio hasta el final, y
 * luego 100. Ahora cada etapa tiene su tramo y se usa lo que de verdad se sabe:
 *
 *   preparar    YouTube aún no ha contestado: no hay número, solo la luz
 *   bajar       el porcentaje real de la nube
 *   convertir   el audio y su carátula: no se puede medir, avanza cada vez más despacio
 *   recoger     los bytes que van llegando a este dispositivo
 */

export const TRAMOS = { preparar: [0, 0], bajar: [0, 80], convertir: [80, 90], recoger: [90, 100] };

/** Dónde está `{ fase, parte }`, de 0 a 100. Sin `parte` (de 0 a 1), al principio del tramo. */
export function metaDe({ fase, parte } = {}) {
    const [a, b] = TRAMOS[fase] ?? TRAMOS.preparar;
    return a + (b - a) * Math.min(1, Math.max(0, parte ?? 0));
}

/** La etapa de una descarga según lo que cuenta la nube. `total`: cuántas canciones trae. */
export function tramoDe(data, total = 1) {
    if (data?.status === 'complete') return { fase: 'recoger' };
    const p = Number.parseFloat(data?.percent);
    const parte = Number.isFinite(p) ? Math.min(1, Math.max(0, p / 100)) : null;
    if (total > 1) {
        const hechas = Math.min(total, data?.current ?? 0);
        if (!hechas && parte === null) return { fase: 'preparar' };
        return { fase: 'bajar', parte: Math.min(1, (hechas + (parte === null || parte === 1 ? 0 : parte)) / total) };
    }
    if (parte === null) return { fase: 'preparar' };
    return parte >= 1 ? { fase: 'convertir' } : { fase: 'bajar', parte };
}

const RIGIDEZ = 38;
/** Puntos por segundo, como mucho: una descarga instantánea también pasa por todos los números. */
const DEPRISA = 95;
const DEPRISA_AL_ACABAR = 190;
/** Lo que tarda en gastar casi todo un tramo que no se puede medir. */
const CALMA_S = 5;

/**
 * El número que se ve: persigue al de verdad como si tirara de él un muelle sin
 * rebote. Nunca vuelve atrás y nunca salta.
 */
export class Marcha {
    valor = 0;
    velocidad = 0;
    #meta = 0;
    #techo = null;
    #acaba = false;

    /** `tramo` si es una descarga; `percent` si quien avisa ya sabe el total (importar, un lote). */
    apuntar({ tramo, percent = 0, terminada = false }) {
        if (terminada) { this.#acaba = true; this.#meta = 100; this.#techo = null; return; }
        const nueva = tramo ? metaDe(tramo) : percent;
        this.#meta = Math.max(this.#meta, Math.min(100, nueva));
        const fin = tramo && tramo.parte == null ? TRAMOS[tramo.fase]?.[1] : null;
        this.#techo = fin > 0 ? fin : null;
    }

    get quieta() { return this.valor === this.#meta && this.#techo === null; }

    avanzar(dt) {
        let queda = Math.min(dt, 0.1);
        // Lo que no se puede medir se acerca al final de su tramo sin llegar nunca
        if (this.#techo !== null) this.#meta += Math.max(0, this.#techo - 0.5 - this.#meta) * (1 - Math.exp(-queda / CALMA_S));
        const tope = this.#acaba ? DEPRISA_AL_ACABAR : DEPRISA;
        const freno = 2 * Math.sqrt(RIGIDEZ);
        while (queda > 1e-6) {
            const h = Math.min(queda, 1 / 240);
            this.velocidad += (RIGIDEZ * (this.#meta - this.valor) - freno * this.velocidad) * h;
            this.velocidad = Math.min(tope, Math.max(0, this.velocidad));
            this.valor = Math.min(this.#meta, this.valor + this.velocidad * h);
            queda -= h;
        }
        if (this.#meta - this.valor < 0.15 && this.#techo === null) { this.valor = this.#meta; this.velocidad = 0; }
        return this.valor;
    }
}

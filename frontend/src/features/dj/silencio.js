/**
 * Cuándo se ha acabado de hablar (plan 32, fase 3). Sin DOM ni audio: recibe el
 * nivel del micrófono, ya filtrado a la banda de la voz (oir.js), cada pocos
 * milisegundos y dice si hay que seguir.
 *
 * - En un coche nunca hay silencio: cuenta como voz lo que sobresale del ruido
 *   más bajo que se ha oído, no un nivel fijo.
 * - Quien aún ha dicho poco («oye DJ, pon algo de… mmm») suele estar pensando:
 *   se le espera más que a quien ya lleva una frase.
 * - Con tanto ruido que la voz no sobresale, no se corta por silencio: corta el
 *   tope o el botón «Listo».
 *
 * Los números salen de seis audios de verdad con ruido de coche añadido.
 */

export const TOPE_MS = 18_000;      // el servidor no lee más de 20 s
const SIN_EMPEZAR_MS = 7_000;       // nadie dice nada
const TOPE_CON_RUIDO_MS = 12_000;   // no se distingue si alguien habla
const PENSANDO_MS = 2_700;
const CALLADO_MS = 2_000;
const FRASE_MS = 2_500;             // con esto dicho, ya es una frase
const VOZ_MINIMA_MS = 250;          // un golpe o un clic no son voz
const VOZ_SOBRE_RUIDO = 1.8;
const NIVEL_MINIMO = 0.003;
const RUIDO_FUERTE = 0.005;

/** `mirar(nivel, ms)`: 'sigue', 'fin' (se manda) o 'nada' (nadie ha hablado). */
export function nuevoSilencio() {
    let suave = null;
    let ruido = Infinity;
    let total = 0;
    let voz = 0;
    let callado = 0;
    return {
        mirar(nivel, ms) {
            total += ms;
            suave = suave === null ? nivel : suave + (nivel - suave) * Math.min(1, ms / 120);
            // El ruido baja al momento y sube despacio: al entrar en la autovía se adapta
            ruido = Math.min(Math.max(ruido, NIVEL_MINIMO / VOZ_SOBRE_RUIDO) * (1 + ms / 12_000), suave);
            const umbral = Math.max(NIVEL_MINIMO, ruido * VOZ_SOBRE_RUIDO);
            callado = suave > umbral ? 0 : callado + ms;
            // Un golpe tarda en irse de la media, pero no del nivel de ahora
            if (callado === 0 && nivel > umbral) voz += ms;
            if (total >= TOPE_MS) return 'fin';
            if (voz < VOZ_MINIMA_MS) {
                if (ruido < RUIDO_FUERTE) return total >= SIN_EMPEZAR_MS ? 'nada' : 'sigue';
                return total >= TOPE_CON_RUIDO_MS ? 'fin' : 'sigue';
            }
            const espera = (voz < FRASE_MS ? PENSANDO_MS : CALLADO_MS) * (ruido < RUIDO_FUERTE ? 1 : 1.4);
            return callado >= espera ? 'fin' : 'sigue';
        },
    };
}

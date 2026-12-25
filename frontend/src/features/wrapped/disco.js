/**
 * El disco del año (plan 35): cada vuelta es una semana y cada trozo de surco,
 * un día. Más grueso, más música; el color, el del artista de ese día.
 *
 * Solo dibuja, en cualquier contexto 2D: lo usan la pantalla, la imagen y el vídeo.
 */

const VUELTA = Math.PI * 2;
const PASO_DIA = VUELTA / 7;
export const NEGRO = '#15110E';
/** Un color por artista, del primero al sexto, y el de todos los demás. */
export const COLORES_DISCO = ['#FF7A3D', '#35C2A5', '#6D8BFF', '#FF4B5C', '#FFC421', '#B7E36B'];
export const COLOR_OTROS = '#F4EDE4';

const BORDE = 0.97;      // el primer surco, en radios
const RECORRIDO = 0.64;  // lo que ocupan los surcos, hasta la etiqueta
const ETIQUETA = 0.27;

/** Dónde empieza el trozo de un día. Arriba, el lunes. */
export const anguloDeDia = (surcos, d) => ((d + surcos.desfase) % 7) * PASO_DIA - Math.PI / 2;

/** A qué distancia del centro está un día, en radios. */
export const radioDeDia = (surcos, d) => BORDE - (RECORRIDO * (d - surcos.desde)) / (surcos.dias - surcos.desde);

/** El giro que pone un día mirando a `hacia` (radianes). */
export const giroPara = (surcos, d, hacia = -Math.PI / 2) => hacia - anguloDeDia(surcos, d) - PASO_DIA / 2;

/**
 * Dibuja el disco.
 *
 * @param hasta Cuántos días van grabados (para verlo grabarse).
 * @param resalta Conjunto de días que brillan; los demás se apagan. null, todos igual.
 * @param elegido Día marcado en blanco, o -1.
 * @param ojo true para el disco que hace de ojo: con pupila y sin el año.
 */
export function pintarDisco(ctx, surcos, { x, y, R, giro = 0, hasta = surcos.dias, resalta = null, elegido = -1, etiqueta, ojo = false, fuente = 'sans-serif', sinAnio = false }) {
    const paso = (R * RECORRIDO * 7) / (surcos.dias - surcos.desde);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 1;
    ctx.fillStyle = NEGRO;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, VUELTA);
    ctx.fill();
    ctx.rotate(giro);
    ctx.lineCap = 'butt';

    // Pocos días que resaltar se marcan más: uno solo no se vería
    const enfasis = !resalta ? 1 : resalta.size < 3 ? 2.2 : resalta.size < 20 ? 1.7 : 1.2;
    const fin = Math.min(surcos.dias, hasta);
    for (let d = surcos.desde; d < fin; d++) {
        const minutos = surcos.minutos[d];
        if (!minutos) continue;
        const brilla = !resalta || resalta.has(d);
        const a = anguloDeDia(surcos, d);
        ctx.globalAlpha = brilla ? 1 : 0.3;
        ctx.strokeStyle = COLORES_DISCO[surcos.colores[d]] ?? COLOR_OTROS;
        ctx.lineWidth = paso * (0.22 + 0.68 * Math.min(1, minutos / surcos.tope)) * (resalta && brilla ? enfasis : 1);
        ctx.beginPath();
        ctx.arc(0, 0, R * radioDeDia(surcos, d), a + 0.02, a + PASO_DIA - 0.02);
        ctx.stroke();
    }

    ctx.globalAlpha = 1;
    if (elegido >= 0) {
        const a = anguloDeDia(surcos, elegido);
        ctx.strokeStyle = '#fff';
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(R * 0.035, paso * 1.4);
        ctx.beginPath();
        ctx.arc(0, 0, R * radioDeDia(surcos, elegido), a + 0.06, a + PASO_DIA - 0.06);
        ctx.stroke();
    }

    ctx.fillStyle = etiqueta;
    ctx.beginPath();
    ctx.arc(0, 0, R * ETIQUETA, 0, VUELTA);
    ctx.fill();
    ctx.fillStyle = NEGRO;
    ctx.beginPath();
    ctx.arc(0, 0, R * (ojo ? 0.13 : 0.022), 0, VUELTA);
    ctx.fill();
    if (!ojo && !sinAnio) {
        const anio = String(surcos.anio);
        ctx.font = `850 ${R * 0.15}px ${fuente}`;
        ctx.textAlign = 'center';
        ctx.fillText(anio.slice(0, 2), -R * 0.13, R * 0.055);
        ctx.fillText(anio.slice(2), R * 0.13, R * 0.055);
    }
    ctx.restore();
}

/** El día que hay en un punto del disco (respecto al centro), o -1. */
export function diaEnPunto(surcos, { dx, dy, R, giro }) {
    const q = Math.hypot(dx, dy) / R;
    if (q > 1.04 || q < ETIQUETA) return -1;
    const vuelta = (((Math.atan2(dy, dx) - giro + Math.PI / 2) / VUELTA) % 1 + 1) % 1;
    const sector = Math.floor(vuelta * 7);
    let mejor = -1;
    let cerca = Infinity;
    for (let d = surcos.desde; d < surcos.dias; d++) {
        if ((d + surcos.desfase) % 7 !== sector) continue;
        const lejos = Math.abs(radioDeDia(surcos, d) - q);
        if (lejos < cerca) { cerca = lejos; mejor = d; }
    }
    return mejor;
}

/**
 * El trozo de canción que suena en «Tu año en un disco» (planes 17 y 35): 15 s
 * desde el minuto 1, con fundido, si está en la biblioteca. Si no se puede, la
 * pantalla se queda en silencio: no es un error que haya que contarle a nadie.
 */

import { resolveStreamSrc } from '../../core/audio-store.js';

export const FRAGMENTO = { desde: 60, duracion: 15, fundido: 1.2, volumen: 0.85 };

let sonando = null;

export function pararFragmento() {
    const a = sonando;
    sonando = null;
    try {
        a?.pause();
        if (a) a.src = '';
    } catch { /* ya estaba parado */ }
}

/** Sube o baja el volumen poco a poco: cortar en seco se oye como un chasquido. */
function fundir(audio, hasta, alAcabar) {
    const desde = audio.volume;
    const pasos = 24;
    let paso = 0;
    const tic = setInterval(() => {
        paso++;
        if (sonando !== audio) { clearInterval(tic); return; }
        audio.volume = Math.max(0, Math.min(1, desde + (hasta - desde) * (paso / pasos)));
        if (paso >= pasos) { clearInterval(tic); alAcabar?.(); }
    }, (FRAGMENTO.fundido * 1000) / pasos);
}

/** Hace sonar una canción de la biblioteca. */
export async function sonarFragmento(song) {
    pararFragmento();
    if (!song) return;
    const a = new Audio();
    sonando = a;
    try {
        const src = await resolveStreamSrc(song);
        if (!src || sonando !== a) return;   // se cambió de pantalla mientras cargaba
        a.src = src;
        a.volume = 0;
        await a.play();
        if (sonando !== a) { a.pause(); return; }
        // Desde el minuto 1, salvo que la canción no llegue: entonces, del principio
        if (Number.isFinite(a.duration) && a.duration > FRAGMENTO.desde + FRAGMENTO.duracion) a.currentTime = FRAGMENTO.desde;
        fundir(a, FRAGMENTO.volumen);
        setTimeout(() => { if (sonando === a) fundir(a, 0, pararFragmento); }, (FRAGMENTO.duracion - FRAGMENTO.fundido) * 1000);
    } catch {
        if (sonando === a) pararFragmento();
    }
}

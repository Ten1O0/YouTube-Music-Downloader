/**
 * La carátula sale de la canción que se ha tocado y vuela hasta el aviso (plan
 * 40): así se ve qué se está descargando y dónde mirar. Si no se ha tocado
 * nada cerca (un lote, una recogida al abrir la app), el aviso aparece solo.
 */

import { animarConMuelle, prefersReducedMotion } from '../motion/spring.js';

const RECIENTE_MS = 1500;
const PIEZAS = '.library-item, .result-item, .ini-fila, .ini-teja, .rec-fila, .dj-vista, .full-player, .player-bar, .selector-fila, .cancion-fila';
const IMAGEN = 'img:not(.dl-banner-arte)';
let toque = null;

document.addEventListener('pointerdown', (ev) => {
    const pieza = ev.target.closest?.(PIEZAS);
    const img = pieza && [...pieza.querySelectorAll(IMAGEN)].find((i) => i.offsetWidth > 20);
    if (!img || ev.target.closest('.queue-panel')) { toque = null; return; }
    toque = { src: img.currentSrc || img.src, caja: img.getBoundingClientRect(), radio: getComputedStyle(img).borderRadius, cuando: performance.now() };
}, { capture: true, passive: true });

/** Vuela hasta `destino` ({ x, y, lado }). Devuelve lo que tarda en llegar, en ms; 0 si no hay de dónde. */
export function volarHasta(destino) {
    const t = toque;
    toque = null;
    if (!t || performance.now() - t.cuando > RECIENTE_MS || prefersReducedMotion() || !t.caja.width) return 0;
    const capa = document.createElement('div');
    const img = document.createElement('img');
    capa.className = 'dl-vuelo';
    img.src = t.src;
    img.alt = '';
    img.style.borderRadius = t.radio;
    capa.append(img);
    capa.style.cssText = `left:${destino.x}px;top:${destino.y}px;width:${destino.lado}px;height:${destino.lado}px`;
    document.body.append(capa);
    const dx = t.caja.left - destino.x, dy = t.caja.top - destino.y, escala = t.caja.width / destino.lado;
    // En horizontal llega antes que en vertical: el recorrido se curva sin calcular ningún arco
    const x = animarConMuelle(capa, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 0.34, bounce: 0 });
    const y = animarConMuelle(img, [{ transform: `translateY(${dy}px) scale(${escala})` }, { transform: 'none' }], { duration: 0.46, bounce: 0.12 });
    if (!x || !y) { capa.remove(); return 0; }
    setTimeout(() => {
        const fin = capa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' });
        fin.onfinish = () => capa.remove();
    }, 430);
    return 400;
}

/**
 * Lo que responde fuera de los avisos (plan 40), en el trozo que se carga de
 * fondo: la nube de cada canción se llena con lo que va llegando, la fila lo
 * celebra al quedarse aquí, y el corazón se enciende con su vuelta de luz.
 */

import { html } from '../../core/html.js';
import { animarConMuelle, prefersReducedMotion } from '../motion/spring.js';

const filasDe = (id) => [...document.querySelectorAll(`.library-item[data-src*="${CSS.escape(id)}"]`)].filter((f) => f.offsetParent);
const enMarcha = new Set();

function alAvanzar({ detail: { videoId, valor, hecha } }) {
    if (valor === null) {
        if (!enMarcha.delete(videoId)) return;
        // La fila se vuelve a pintar como tuya: se espera a verla
        requestAnimationFrame(() => requestAnimationFrame(() => {
            for (const fila of filasDe(videoId)) { fila.style.removeProperty('--llena'); fila.removeAttribute('data-bajando'); if (hecha) llegar(fila); }
        }));
        return;
    }
    enMarcha.add(videoId);
    for (const fila of filasDe(videoId)) {
        fila.setAttribute('data-bajando', '');
        fila.style.setProperty('--llena', `${Math.max(6, valor).toFixed(0)}%`);
    }
}

/** Ya está aquí: la carátula coge aire y una luz cruza la fila una vez. */
function llegar(fila) {
    if (prefersReducedMotion() || fila.classList.contains('library-item-nube')) return;
    animarConMuelle(fila.querySelector('.library-item-thumb'), [{ scale: 0.8 }, { scale: 1 }], 'bouncy');
    const luz = document.createElement('span');
    luz.className = 'fila-luz';
    fila.append(luz);
    const paso = luz.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(260%)' }], { duration: 760, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' });
    paso.onfinish = paso.oncancel = () => luz.remove();
}

function alCorazon(ev) {
    const boton = ev.target.closest?.('.favorite-btn, .fp-fav-btn');
    const icono = boton?.querySelector('svg');
    if (!icono || prefersReducedMotion()) return;
    const antes = boton.classList.contains('active');
    // Guardarlo puede tardar unos milisegundos, y la fila puede volver a pintarse
    setTimeout(() => {
        if (!boton.isConnected || boton.classList.contains('active') === antes) return;
        if (antes) { animarConMuelle(icono, [{ scale: 0.78 }, { scale: 1 }], 'snappy'); return; }
        animarConMuelle(icono, [{ scale: 0.55 }, { scale: 1 }], { duration: 0.42, bounce: 0.45 });
        const c = icono.getBoundingClientRect(), lado = c.width * 2.1;
        const luz = document.createElement('span');
        luz.className = 'corazon-luz';
        luz.style.cssText = `left:${c.left + c.width / 2 - lado / 2}px;top:${c.top + c.height / 2 - lado / 2}px;width:${lado}px;height:${lado}px`;
        luz.innerHTML = html`<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18.5" pathLength="1"/></svg>`.toString();
        document.body.append(luz);
        luz.querySelector('circle').animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 340, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', fill: 'forwards' });
        luz.animate([{ opacity: 1, scale: 0.8 }, { opacity: 1, scale: 1, offset: 0.55 }, { opacity: 0, scale: 1.18 }], { duration: 620 }).onfinish = () => luz.remove();
    }, 40);
}

document.addEventListener('descarga-avance', alAvanzar);
document.addEventListener('click', alCorazon, { capture: true, passive: true });

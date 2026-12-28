/**
 * Los avisos de descarga del escritorio y del coche (planes 09 y 40): tarjetas
 * apiladas arriba a la derecha, de la más nueva a la más antigua. El borde de
 * cada una es su progreso (marcador.js).
 */

import { html, seguro } from '../../core/html.js';
import { caratulaDe } from '../../core/portada-generada.js';
import { posicionesPila, terminado, textoDeLote, textoHecho } from '../downloads-hud.js';
import { Spring, animarConMuelle, prefersReducedMotion } from '../motion/spring.js';
import { MUELLES, Marcador, marcaHtml } from './marcador.js';
import { volarHasta } from './origen.js';
import { textoDeMarcha } from './textos-marcha.js';
import './descargas.css';

const FUERA = 360;
const MAX_VISIBLES = 3;
const RADIO = 20;
const X_SVG = seguro('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>');

export function createBannerView({ root, t, onCancel, onRetry = () => {}, onDismiss = () => {} }) {
    const pila = document.createElement('div');
    pila.className = 'dl-banners';
    root.append(pila);
    const mas = document.createElement('div');
    mas.className = 'dl-banners-mas';
    mas.hidden = true;
    pila.append(mas);

    const banners = new Map(); // id -> { el, x, y, alto, marcador }
    let orden = [];            // del más nuevo al más antiguo
    let raton = false;
    pila.addEventListener('mouseenter', () => { raton = true; });
    pila.addEventListener('mouseleave', () => { raton = false; });

    function recolocar() {
        const pos = posicionesPila(orden.map((id) => banners.get(id).alto), 10, MAX_VISIBLES);
        let fondo = 0;
        orden.forEach((id, i) => {
            const b = banners.get(id);
            const oculto = pos[i] === null;
            b.el.classList.toggle('dl-oculto', oculto);
            if (oculto) return;
            b.y.to(pos[i], { preset: MUELLES.alto });
            fondo = pos[i] + b.alto + 10;
        });
        const ocultos = pos.filter((p) => p === null).length;
        mas.hidden = ocultos === 0;
        mas.textContent = t('hud_more', { n: ocultos });
        mas.style.transform = `translateY(${fondo}px)`;
    }

    function estadoDe(item) {
        if (item.tipo === 'lote') return textoDeLote(item, t);
        if (item.status === 'complete') return textoHecho(item, t);
        if (item.status === 'error') return t('hud_failed');
        if (item.status === 'cancelling') return t('cancelling');
        return item.info?.verbo || textoDeMarcha(item.tramo?.fase ?? 'preparar');
    }

    function pintar(b, item) {
        const $ = (s) => b.el.querySelector(s);
        $('.dl-banner-titulo').textContent = item.info?.title || t('initializing');
        const img = $('.dl-banner-arte'), src = caratulaDe(item.info);
        if (img.getAttribute('src') !== src) img.setAttribute('src', src);
        $('.dl-banner-estado').textContent = estadoDe(item);
        b.el.dataset.state = item.status;
        b.el.toggleAttribute('data-lote', item.tipo === 'lote');
        // Un lote con fallos: «Reintentar», y la X lo cierra (plan 20)
        $('.dl-reintentar').hidden = !(item.tipo === 'lote' && item.status === 'error' && item.alReintentar);
        const cerrar = $('.dl-cancelar');
        cerrar.setAttribute('aria-label', t(terminado(item) ? 'hud_dismiss' : item.tipo === 'lote' ? 'hud_cancel_batch' : 'cancel_download'));
        cerrar.hidden = item.status === 'complete';
        b.marcador.seguir(item);
    }

    return {
        dwell: { complete: 2700, error: 2900 },
        retener: () => raton,
        add(item) {
            const el = document.createElement('div');
            el.className = 'dl-banner glass-thick';
            el.innerHTML = html`
                <img class="dl-banner-arte" alt="" onerror="this.src='favicon.png'">
                <div class="dl-banner-texto"><b class="dl-banner-titulo"></b><span class="dl-banner-estado"></span></div>
                ${marcaHtml()}
                <button type="button" class="dl-accion dl-reintentar" hidden>${t('hud_retry')}</button>
                <button type="button" class="dl-cancelar" aria-label="${t('cancel_download')}">${X_SVG}</button>`;
            pila.append(el);
            el.querySelector('.dl-cancelar').addEventListener('click', () => (terminado(item) ? onDismiss(item.id) : onCancel(item.id)));
            el.querySelector('.dl-reintentar').addEventListener('click', () => onRetry(item.id));

            const caja = pila.getBoundingClientRect();
            const vuelo = volarHasta({ x: caja.left + 13, y: caja.top + 13, lado: 40 });
            let x = vuelo ? 0 : FUERA, y = 0;
            const mover = () => { el.style.transform = `translate(${x}px, ${y}px)`; };
            const b = {
                el,
                alto: 0,
                marcador: new Marcador(el, {
                    medidas: () => ({ ancho: el.offsetWidth, alto: b.alto || 66, radio: RADIO }),
                    // Al cerrarse el círculo coge aire: se estrecha, crece y se asienta
                    alCerrar: () => animarConMuelle(el, [{ scale: '0.965 1.05' }, { scale: '1 1' }], MUELLES.ancho),
                }),
                x: new Spring({ value: x, preset: MUELLES.alto, precision: 0.3, onUpdate: (v) => { x = v; mover(); } }),
                y: new Spring({ value: 0, preset: MUELLES.alto, precision: 0.3, onUpdate: (v) => { y = v; mover(); } }),
            };
            banners.set(item.id, b);
            b.alto = el.offsetHeight || 66;
            pintar(b, item);
            mover();
            orden.unshift(item.id);
            recolocar();
            if (vuelo) {
                // La carátula viene de la canción que se ha tocado: la tarjeta crece a su alrededor
                const arte = el.querySelector('.dl-banner-arte');
                arte.style.opacity = '0';
                setTimeout(() => { arte.style.opacity = ''; }, vuelo);
                animarConMuelle(el, [{ scale: '0.5 0.6', opacity: 0 }, { opacity: 1, offset: 0.25 }, { scale: '1 1', opacity: 1 }], MUELLES.alto);
            } else b.x.to(0);
        },
        update(item) {
            const b = banners.get(item.id);
            if (b) pintar(b, item);
        },
        /** El aviso provisional pasa a llamarse como la descarga de la nube (plan 24). */
        renombrar(viejo, nuevo) {
            const b = banners.get(viejo);
            if (!b) return;
            banners.delete(viejo);
            banners.set(nuevo, b);
            orden = orden.map((id) => (id === viejo ? nuevo : id));
        },
        complete(item) {
            const b = banners.get(item.id);
            if (b) pintar(b, item);
        },
        fail(item) {
            const b = banners.get(item.id);
            if (!b) return;
            pintar(b, item);
            // «No»: una sacudida de lado, que se apaga sola
            if (!prefersReducedMotion()) b.x.to(0, { preset: MUELLES.lado, velocity: 620 });
        },
        async remove(id) {
            const b = banners.get(id);
            if (!b) return;
            banners.delete(id);
            orden = orden.filter((i) => i !== id);
            recolocar();
            b.el.style.pointerEvents = 'none';
            await b.x.to(FUERA, { preset: MUELLES.recoger, velocity: -260 });
            b.marcador.parar();
            b.el.remove();
        },
        destroy() {
            for (const b of banners.values()) b.marcador.parar();
            pila.remove();
        },
    };
}

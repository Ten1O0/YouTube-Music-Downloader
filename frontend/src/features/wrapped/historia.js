/**
 * «Tu año en un disco» (plan 35): la historia del año, a pantalla completa.
 *
 * Un disco dibujado con las escuchas del año y una cámara que lo recorre. Se
 * pasa de pantalla tocando a la derecha (a la izquierda, atrás), con las flechas
 * o con los botones; deslizar hacia abajo, Escape o «atrás» la cierran. No avanza
 * sola: en varias pantallas se juega.
 *
 * Con «Reducir movimiento» el disco no gira, la cámara salta y no hay entradas.
 */

import './anio.css';
import { html } from '../../core/html.js';
import { caratulaDe } from '../../core/portada-generada.js';
import { i18n } from '../../i18n/language-manager.js';
import { NavigationModule } from '../../ui/navigation.js';
import { trackVerticalDrag, shouldDismiss } from '../../ui/motion/gesture.js';
import { prefersReducedMotion, scheduler } from '../../ui/motion/spring.js';
import { LibraryModule } from '../library/library.js';
import { PlayerModule } from '../player/player.js';
import { esNube } from '../sync/fusion.js';
import { miniaturaDe } from '../sync/validar.js';
import { animalDe } from './animales.js';
import { resumenDelAnio } from './datos.js';
import { pintarDisco } from './disco.js';
import { pararFragmento, sonarFragmento } from './fragmento.js';
import { compartirDisco, formatoDeVideo } from './compartir.js';
import { encajarTitular, FUENTE_ANIO } from './letras.js';
import { PANTALLAS, pantallasDe, POCO, TONOS } from './pantallas.js';
import { cargarTextosAnio } from './textos.js';

const CAPA = 'wrappedView';
const GIRO = 0.12;                 // vueltas tranquilas, en radianes por segundo
const PUNTOS_POR_PIXEL = 2;        // más nitidez no se nota y cuesta el doble
const TODOS_LADOS = Math.PI * 2;

export const HistoriaModule = (() => {
    let vista = null;
    let capa = null;
    let lienzo = null;
    let ctx = null;
    let abierta = false;
    let orden = [];
    let indice = 0;
    let resumen = null;
    let biblioteca = new Map();
    let reanudarMusica = false;
    let rafId = null;
    let ultimoCuadro = 0;
    let esperas = [];
    let g = null;

    const el = (id) => document.getElementById(id);

    // ========================================
    // La escena: el disco y la cámara
    // ========================================

    function nuevaEscena(h) {
        return {
            s: resumen.surcos,
            resumen,
            h,
            quieto: prefersReducedMotion(),
            hayVideo: Boolean(formatoDeVideo()),
            ancho: 0, alto: 0, apaisado: false,
            cam: null, meta: null,
            hasta: resumen.surcos.dias, resalta: null, elegido: -1, gira: GIRO, ojos: null, sol: null,
            etiqueta: '', cuadro: null, colocado: null, enDisco: null, grabando: false,
            resuelto: false, tono: 0,
            q: (sel) => capa.querySelector(sel),
            todos: (sel) => [...capa.querySelectorAll(sel)],
            caja(sel) {
                const base = vista.getBoundingClientRect();
                const r = capa.querySelector(sel)?.getBoundingClientRect();
                return r ? { top: r.top - base.top, bottom: r.bottom - base.top } : { top: base.height, bottom: 0 };
            },
            poner(fondo, tinta) {
                g.etiqueta = fondo;
                vista.style.setProperty('--fondo', fondo);
                vista.style.setProperty('--tinta', tinta);
            },
            figura: (svg) => { vista.querySelector('.anio-figura').innerHTML = svg.toString(); },
            portada: (cancion, tam) => html`<img class="anio-portada ${tam}" src="${caratulaDe(enBiblioteca(cancion))}" alt="" onerror="this.src='favicon.png'">`,
            // Solo las descargadas: una de la nube gastaría del límite del día (plan 36)
            sonar(cancion) {
                const song = biblioteca.get(cancion?.videoId);
                if (song && !esNube(song)) sonarFragmento(song);
            },
            luego: (fn, ms) => esperas.push(setTimeout(fn, ms)),
            avanzar: () => siguiente(),
            repintar: () => pintar(),
            compartir,
        };
    }

    /** La canción de la biblioteca, con su carátula; si ya no está, la de YouTube o una generada. */
    const enBiblioteca = (c) => biblioteca.get(c.videoId)
        ?? { videoId: c.videoId, title: c.cancion, artist: c.artista, thumbnail: c.videoId ? miniaturaDe(c.videoId) : '' };

    function dibujar() {
        if (!ctx || !g.cam) return;
        ctx.clearRect(0, 0, g.ancho, g.alto);
        const { x, y, R, giro } = g.cam;
        const comun = { hasta: g.hasta, resalta: g.resalta, etiqueta: g.etiqueta, fuente: FUENTE_ANIO };
        if (g.ojos) {
            for (const lado of [-1, 1]) {
                pintarDisco(ctx, g.s, { x: g.ojos.x + lado * g.ojos.dx, y: g.ojos.y, R: g.ojos.R, giro: -lado * giro, etiqueta: '#FFC421', ojo: true });
            }
            return;
        }
        pintarDisco(ctx, g.s, { x, y, R, giro, elegido: g.elegido, sinAnio: g.grabando, ...comun });
    }

    function mover(dt) {
        const k = g.quieto ? 1 : 1 - Math.exp(-dt * 5.2);
        for (const eje of ['x', 'y', 'R']) g.cam[eje] += (g.meta[eje] - g.cam[eje]) * k;
        if (g.meta.giro === undefined) {
            if (!g.quieto) g.cam.giro += g.gira * dt;
            return;
        }
        // Por el camino corto
        let falta = (g.meta.giro - g.cam.giro) % TODOS_LADOS;
        if (falta > Math.PI) falta -= TODOS_LADOS;
        if (falta < -Math.PI) falta += TODOS_LADOS;
        g.cam.giro += falta * k;
    }

    function cuadro(marca) {
        rafId = null;
        if (!abierta) return;
        const ahora = Number.isFinite(marca) ? marca : scheduler.now();
        const dt = Math.min(0.05, Math.max(0, ahora - ultimoCuadro) / 1000);
        ultimoCuadro = ahora;
        mover(dt);
        g.cuadro?.(dt);
        dibujar();
        rafId = scheduler.request(cuadro);
    }

    // ========================================
    // Pantallas
    // ========================================

    const actual = () => (resumen.suficiente ? PANTALLAS[orden[indice]] : POCO);

    function medir() {
        g.ancho = vista.clientWidth;
        g.alto = vista.clientHeight;
        g.apaisado = g.ancho > g.alto;
        vista.classList.toggle('apaisado', g.apaisado);
        const nitidez = Math.min(PUNTOS_POR_PIXEL, globalThis.devicePixelRatio || 1);
        lienzo.width = Math.round(g.ancho * nitidez);
        lienzo.height = Math.round(g.alto * nitidez);
        ctx = lienzo.getContext?.('2d') ?? null;
        ctx?.setTransform(nitidez, 0, 0, nitidez, 0, 0);
    }

    /** El sitio que dejan los textos, en vertical. */
    function hueco() {
        const abajo = ['.anio-pie', '.anio-juego'].map((sel) => g.caja(sel).top).filter((y) => y > 0);
        return { y0: g.caja('.anio-texto').bottom, y1: Math.min(g.alto, ...abajo) };
    }

    function pintar({ entrando = true } = {}) {
        const p = actual();
        esperas.forEach(clearTimeout);
        esperas = [];
        Object.assign(g, { cuadro: null, colocado: null, enDisco: null, grabando: false, ojos: null, sol: null, elegido: -1, gira: GIRO, hasta: g.s.dias });
        g.figura('');
        vista.dataset.pantalla = resumen.suficiente ? orden[indice] : 'poco';
        if (p.fondo) g.poner(p.fondo, p.tinta);
        capa.classList.toggle('sin-entrada', !entrando || g.quieto);
        capa.innerHTML = p.html(g).toString();
        g.resalta = p.resalta?.(g.s, g) ?? null;
        g.todos('[data-titular]').forEach(encajarTitular);
        g.meta = p.camara(g, hueco());
        g.cam ??= { giro: 0, ...g.meta };
        pararFragmento();
        p.montar?.(g);
        g.colocado?.(g.meta);
        vista.querySelectorAll('.anio-barras i').forEach((b, i) => b.classList.toggle('vista', i <= indice));
        el('anioAnterior')?.toggleAttribute('disabled', indice === 0);
        el('anioSiguiente')?.toggleAttribute('disabled', indice >= orden.length - 1);
    }

    function ir(nuevo) {
        if (!abierta || nuevo < 0 || nuevo >= orden.length) return;
        // Al volver a la canción desde atrás, se adivina otra vez; desde delante ya se sabe
        if (orden[nuevo] === 'cancion') g.resuelto = nuevo < indice;
        indice = nuevo;
        pintar();
    }
    const siguiente = () => ir(indice + 1);
    const anterior = () => ir(indice - 1);

    async function compartir(boton) {
        const como = boton.dataset.hacer;
        const antes = boton.textContent;
        g.todos('[data-hacer]').forEach((b) => { b.disabled = true; });
        boton.textContent = g.h.t('preparando');
        let dicho = antes;
        try {
            const donde = await compartirDisco({ surcos: g.s, h: g.h, tono: TONOS[g.tono], animal: animalDe(g.s.ejes), como });
            if (donde) dicho = g.h.t('guardado', { donde });
        } catch (e) {
            console.warn('[Resumen] No se pudo compartir:', e);
            dicho = g.h.t('fallo');
        }
        if (!boton.isConnected) return;
        boton.textContent = dicho;
        g.todos('[data-hacer]').forEach((b) => { b.disabled = false; });
        if (dicho !== antes) g.luego(() => { boton.textContent = antes; }, 4000);
    }

    // ========================================
    // Toques, gestos y teclado
    // ========================================

    const JUEGO = 'button, input, [role="slider"], .anio-dia';
    let enlazado = false;

    function enlazar() {
        if (enlazado) return;
        enlazado = true;
        let toque = { x: 0, y: 0, disco: false };

        /** El punto respecto al centro del disco, si cae dentro. */
        const alDisco = (ev) => {
            if (!g?.enDisco || ev.target.closest(JUEGO)) return null;
            const r = vista.getBoundingClientRect();
            const [dx, dy] = [ev.clientX - r.left - g.cam.x, ev.clientY - r.top - g.cam.y];
            return Math.hypot(dx, dy) < g.cam.R * 1.05 ? [dx, dy] : null;
        };
        vista.addEventListener('pointerdown', (ev) => {
            const punto = alDisco(ev);
            toque = { x: ev.clientX, y: ev.clientY, disco: Boolean(punto) };
            if (punto) g.enDisco(...punto);
        });
        vista.addEventListener('pointermove', (ev) => {
            if (!ev.buttons || !toque.disco) return;
            const punto = alDisco(ev);
            if (punto) g.enDisco(...punto);
        });
        const botones = { anioAnterior: anterior, anioSiguiente: siguiente, anioCerrar: () => cerrar() };
        vista.addEventListener('click', (ev) => {
            const boton = botones[ev.target.closest('button')?.id];
            if (boton) { boton(); return; }
            if (!abierta || toque.disco || ev.target.closest(JUEGO)) return;
            if (Math.hypot(ev.clientX - toque.x, ev.clientY - toque.y) > 12) return;
            const r = vista.getBoundingClientRect();
            if ((ev.clientX - r.left) / r.width < 0.28) { anterior(); return; }
            if (!actual().tocar?.(g)) siguiente();
        });

        // Deslizar hacia abajo cierra, como las hojas del plan 09
        trackVerticalDrag(vista, {
            canStart: (ev) => abierta && !toque.disco && !ev.target.closest(JUEGO),
            onMove: (dy) => { vista.style.transform = `translateY(${Math.max(0, dy)}px)`; },
            onEnd: ({ offset, velocity }) => {
                vista.style.transform = '';
                if (offset > 0 && shouldDismiss({ offset, velocity, size: g.alto || 800 })) cerrar();
            },
        });

        // En captura: las flechas y el espacio son de la historia, no del reproductor
        document.addEventListener('keydown', (ev) => {
            if (!abierta) return;
            const suyo = ev.target.matches?.('input, [role="slider"]');
            const accion = { Escape: cerrar, ArrowRight: siguiente, ArrowLeft: anterior }[ev.key];
            if (accion && !(suyo && ev.key !== 'Escape')) {
                ev.preventDefault();
                accion();
            }
            if (ev.key === 'Tab') retenerFoco(ev);
            if (!suyo || ev.key === 'Escape') ev.stopPropagation();
        }, true);

        globalThis.addEventListener?.('resize', () => {
            if (!abierta) return;
            medir();
            pintar({ entrando: false });
            g.cam = { ...g.cam, x: g.meta.x, y: g.meta.y, R: g.meta.R };
        });
    }

    /** El tabulador no se sale de la historia. */
    function retenerFoco(ev) {
        const paradas = [...vista.querySelectorAll('button, input, [tabindex="0"]')].filter((n) => !n.disabled && n.offsetParent);
        if (!paradas.length) return;
        const [primero, ultimo] = [paradas[0], paradas.at(-1)];
        const donde = document.activeElement;
        if (ev.shiftKey ? donde === primero || !vista.contains(donde) : donde === ultimo || !vista.contains(donde)) {
            ev.preventDefault();
            (ev.shiftKey ? ultimo : primero).focus();
        }
    }

    // ========================================
    // Abrir y cerrar
    // ========================================

    /** true si alguna de las dos pletinas está sonando (plan 12 usa dos). */
    const musicaSonando = () => ['mainAudio', 'deckAudio'].some((id) => {
        const a = el(id);
        return Boolean(a && !a.paused && !a.ended && a.currentTime > 0);
    });

    function montar(h) {
        vista.setAttribute('lang', h.idioma);
        vista.setAttribute('aria-label', h.t('final_sin', { anio: resumen.anio }).replace('|', ' '));
        const flecha = (d) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
        vista.innerHTML = html`<svg class="anio-figura" aria-hidden="true"></svg><canvas aria-hidden="true"></canvas>
            <div class="anio-capa" aria-live="polite"></div>
            <div class="anio-barras" aria-hidden="true">${orden.map(() => html`<i></i>`)}</div>
            <button type="button" id="anioAnterior" class="anio-paso" aria-label="${h.t('anterior')}">${flecha('M15 5l-7 7 7 7')}</button>
            <button type="button" id="anioSiguiente" class="anio-paso" aria-label="${h.t('siguiente')}">${flecha('M9 5l7 7-7 7')}</button>
            <button type="button" id="anioCerrar" aria-label="${h.t('cerrar')}">${flecha('M6 6l12 12M18 6L6 18')}</button>`.toString();
        capa = vista.querySelector('.anio-capa');
        lienzo = vista.querySelector('canvas');
    }

    /** La letra, antes de medir nada: con la de respaldo, los titulares saldrían con otro ancho. */
    const esperarLetra = () => Promise.race([
        Promise.all([500, 850].map((peso) => document.fonts?.load(`${peso} 40px Anybody`))).catch(() => {}),
        new Promise((listo) => { setTimeout(listo, 1500); }),
    ]);

    /** Abre la historia de un año (con `listo`, sin volver a reunirlo). Devuelve el resumen que ha usado. */
    async function abrir(anio = new Date().getFullYear(), listo = null) {
        if (abierta) return resumen;
        vista = el(CAPA);
        if (!vista) return null;
        abierta = true;
        let h;
        try {
            [resumen, h] = await Promise.all([listo ?? resumenDelAnio(anio), cargarTextosAnio(i18n.currentLang), esperarLetra()]);
            biblioteca = new Map((await LibraryModule.getLibrary()).filter((s) => s.videoId).map((s) => [s.videoId, s]));
        } catch (e) {
            abierta = false;
            throw e;
        }

        orden = resumen.suficiente ? pantallasDe(resumen.surcos) : [];
        indice = 0;
        montar(h);
        g = nuevaEscena(h);

        // La música del usuario se aparta: la historia tiene su propio sonido
        reanudarMusica = musicaSonando();
        if (reanudarMusica) PlayerModule.pause();

        vista.classList.remove('hidden');
        vista.setAttribute('aria-hidden', 'false');
        document.body.classList.add('anio-abierto');
        try { NavigationModule.pushOverlayState(CAPA); } catch { /* sin historial */ }

        medir();
        enlazar();
        pintar();
        vista.focus?.({ preventScroll: true });
        ultimoCuadro = scheduler.now();
        rafId = scheduler.request(cuadro);
        return resumen;
    }

    function ocultar() {
        if (!abierta) return;
        abierta = false;
        if (rafId !== null) scheduler.cancel(rafId);
        rafId = null;
        esperas.forEach(clearTimeout);
        esperas = [];
        pararFragmento();
        vista.classList.add('hidden');
        vista.setAttribute('aria-hidden', 'true');
        vista.style.transform = '';
        vista.innerHTML = '';
        document.body.classList.remove('anio-abierto');
        if (reanudarMusica) {
            reanudarMusica = false;
            PlayerModule.resume();
        }
    }

    function cerrar() {
        if (!abierta) return;
        ocultar();
        try { NavigationModule.olvidarOverlay(CAPA); } catch { /* sin historial */ }
    }

    // El «atrás» de Android y el del navegador
    NavigationModule.registrarCapa({ id: CAPA, abierta: () => abierta, cerrar: ocultar });

    return {
        abrir,
        cerrar,
        siguiente,
        anterior,
        estaAbierta: () => abierta,
        indiceActual: () => indice,
        cuantasPantallas: () => orden.length,
        resumenActual: () => resumen,
    };
})();

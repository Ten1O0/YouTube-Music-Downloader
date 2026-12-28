/**
 * La isla de descargas del móvil (planes 09 y 40).
 *
 * Nace como una píldora, se tensa y se abre con la canción; a los tres segundos
 * se recoge a su tamaño corto, con la carátula y el número, y deja libre la
 * cabecera. Su borde es el progreso (marcador.js). Al terminar se abre otra
 * vez, dice «Descargada» y se va por donde vino.
 */

import { html, seguro } from '../../core/html.js';
import { caratulaDe } from '../../core/portada-generada.js';
import { filasDeIsla, resumenDescargas, terminado, textoDeLote, textoHecho } from '../downloads-hud.js';
import { Spring, prefersReducedMotion } from '../motion/spring.js';
import { LADO, huecoDeCabecera } from './hueco.js';
import { MUELLES, Marcador, marcaHtml } from './marcador.js';
import { volarHasta } from './origen.js';
import { textoDeMarcha } from './textos-marcha.js';
import './descargas.css';

const PILDORA = { w: 96, h: 30 };
const TENSA = { w: 118, h: 26 };
const ALTO_RESUMEN = 64;
const ALTO_FILA = 52;
const MAX_FILAS = 4;
const RECOGER_MS = 3200;
/** Con cuánto empujón se abre y se cierra, en px por segundo. */
const EMPUJE = { ancho: 260, alto: 190 };

const X_SVG = seguro('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>');

export function createIslandView({ root, t, onCancel, onRetry = () => {}, onDismiss = () => {} }) {
    const el = document.createElement('div');
    el.className = 'dl-island';
    el.hidden = true;
    el.innerHTML = html`
        <button class="dl-island-resumen" type="button" aria-expanded="false">
            <span class="dl-island-artes"></span>
            <span class="dl-island-texto"><b class="dl-island-titulo"></b><span class="dl-island-estado"></span></span>
            ${marcaHtml()}
        </button>
        <button type="button" class="dl-cancelar dl-cancelar-unica" hidden>${X_SVG}</button>
        <ul class="dl-island-lista"></ul>`;
    root.append(el);

    const $ = (s) => el.querySelector(s);
    const resumen = $('.dl-island-resumen'), artes = $('.dl-island-artes'), lista = $('.dl-island-lista'), laX = $('.dl-cancelar-unica');
    let ancho = PILDORA.w, alto = PILDORA.h, lado = 0, subida = 0;
    let items = [], desplegada = false, corta = false, turno = 0, reloj = 0, dibujadas = '', listaDicha = '';

    const marcador = new Marcador(el, {
        medidas: () => ({ ancho, alto, radio: Math.min(alto / 2, 32) }),
        alCerrar: () => empujar(-240, 120),
    });
    const tamano = () => {
        el.style.width = `${ancho}px`;
        el.style.height = `${alto}px`;
        el.style.borderRadius = `${Math.min(alto / 2, 32)}px`;
        // 0, corta; 1, abierta: la carátula y los textos lo siguen
        el.style.setProperty('--abierta', Math.min(1, Math.max(0, (alto - LADO) / (ALTO_RESUMEN - LADO))).toFixed(3));
        marcador.encajar();
    };
    const sitio = () => { el.style.transform = `translate(calc(-50% + ${lado.toFixed(1)}px), ${subida.toFixed(1)}px)`; };
    const mAncho = new Spring({ value: PILDORA.w, preset: MUELLES.ancho, precision: 0.3, onUpdate: (v) => { ancho = Math.max(24, Math.min(v, (root.clientWidth || globalThis.innerWidth) - 8)); tamano(); } });
    const mAlto = new Spring({ value: PILDORA.h, preset: MUELLES.alto, precision: 0.3, onUpdate: (v) => { alto = Math.max(20, v); tamano(); } });
    const mLado = new Spring({ value: 0, preset: MUELLES.lado, precision: 0.2, onUpdate: (v) => { lado = v; sitio(); } });
    const mSubida = new Spring({ value: 0, preset: MUELLES.recoger, precision: 0.3, onUpdate: (v) => { subida = v; sitio(); } });

    /** Un empujón en la dirección del cambio: sigue hacia donde iba, con más prisa. */
    function empujar(vAncho, vAlto) {
        mAncho.to(mAncho.target, { velocity: mAncho.velocity + vAncho });
        mAlto.to(mAlto.target, { velocity: mAlto.velocity + vAlto });
    }

    /** Las que falló, si acabaron todas (que un visto las taparía); con alguna en marcha, solo esas. */
    function aLaVista() {
        const falladas = items.every(terminado) ? items.filter((i) => i.status === 'error') : [];
        return [falladas, items.filter((i) => !terminado(i)), items].find((l) => l.length) ?? items;
    }

    const filasALaVista = () => (desplegada ? filasDeIsla(aLaVista().slice(0, MAX_FILAS), MAX_FILAS) : []);

    function destino() {
        const pantalla = root.clientWidth || globalThis.innerWidth || 390, disponible = pantalla - 20;
        if (corta && !desplegada) return huecoDeCabecera(pantalla);
        const filas = filasALaVista().reduce((n, f) => n + (f.tipo === 'item' ? 1 : 0.62), 0);
        return { w: Math.min(disponible, 420), h: ALTO_RESUMEN + (filas ? Math.round(filas * ALTO_FILA) + 8 : 0) };
    }

    /** Al crecer rebota y al recogerse no: tan fina, un rebote parecería un parpadeo. */
    function medir() {
        const d = destino(), crece = d.h > alto;
        el.toggleAttribute('data-circulo', d.w === LADO);
        // Los títulos de la cabecera se recortan antes de llegar a ella
        document.documentElement.style.setProperty('--hueco-pildora', d.lado === undefined ? '0px' : `${d.w + 8}px`);
        mLado.to(d.lado ?? 0, { preset: crece ? MUELLES.alto : MUELLES.recoger });
        mAncho.to(d.w, { preset: crece ? MUELLES.ancho : MUELLES.recoger });
        mAlto.to(d.h, { preset: crece ? MUELLES.alto : MUELLES.recoger });
    }

    function abrir() {
        corta = false;
        clearTimeout(reloj);
        // Un lote con fallos espera a que se decida: no se recoge solo
        reloj = setTimeout(() => {
            if (!items.length || items.every(terminado)) return;
            corta = true;
            medir();
        }, RECOGER_MS);
        medir();
    }

    function estadoDe(unica, hecha, fallo) {
        if (unica?.tipo === 'lote') return textoDeLote(unica, t);
        if (hecha) return textoHecho(unica, t);
        if (fallo) return t('hud_failed');
        if (unica?.status === 'cancelling') return t('cancelling');
        // Una tarea que no es una descarga (una importación) trae su propio verbo
        if (unica?.info?.verbo) return unica.info.verbo;
        return textoDeMarcha(unica ? unica.tramo?.fase ?? 'preparar' : 'bajar');
    }

    function pintar() {
        const vistas = aLaVista();
        const unica = vistas.length === 1 ? vistas[0] : null;
        const acabadas = items.length > 0 && items.every(terminado);
        const fallo = acabadas && items.some((i) => i.status === 'error');
        el.dataset.state = !items.length ? 'vacia' : fallo ? 'error' : acabadas ? 'hecha' : 'activa';
        $('.dl-island-titulo').textContent = unica ? (unica.info?.title || t('initializing')) : t('hud_count', { n: vistas.length });
        $('.dl-island-estado').textContent = estadoDe(unica, acabadas && !fallo, fallo);
        resumen.setAttribute('aria-expanded', String(desplegada));

        const caras = vistas.slice(0, 3).map((i) => caratulaDe(i.info));
        if (caras.join() !== dibujadas) {
            dibujadas = caras.join();
            artes.innerHTML = caras.map((src) => html`<img src="${src}" alt="" onerror="this.src='favicon.png'">`).join('');
        }
        // Con una sola, cancelar va en la cabecera
        const cancelable = desplegada && unica && !terminado(unica) && unica.status !== 'cancelling';
        laX.hidden = !cancelable;
        if (cancelable) {
            laX.dataset.cancel = unica.id;
            laX.setAttribute('aria-label', t(unica.tipo === 'lote' ? 'hud_cancel_batch' : 'cancel_download'));
        }
        pintarLista();
        if (!items.length) return;
        const r = resumenDescargas(items);
        marcador.seguir(unica ?? { status: fallo ? 'error' : acabadas ? 'complete' : 'downloading', percent: r.percent });
    }

    /** Solo se rehace si cambia: repintarla en cada aviso cortaba las pulsaciones. */
    function pintarLista() {
        const filas = filasALaVista().map((f) => {
            const i = f.item;
            if (f.tipo === 'sub') return html`<li class="dl-fila-sub ${f.fallida ? 'dl-fila-fallida' : ''}" data-id="${i.id}"><span class="dl-fila-texto"><span>${f.titulo || t('initializing')}</span></span></li>`;
            if (f.tipo === 'acciones') {
                return html`<li class="dl-fila-acciones" data-id="${i.id}">
                    <button type="button" class="dl-accion" data-retry="${i.id}">${t('hud_retry')}</button>
                    <button type="button" class="dl-accion dl-accion-suave" data-dismiss="${i.id}">${t('hud_dismiss')}</button></li>`;
            }
            const texto = estadoDe(i, i.status === 'complete', i.status === 'error');
            return html`<li data-id="${i.id}"><img src="${caratulaDe(i.info)}" alt="" onerror="this.src='favicon.png'">
                <span class="dl-fila-texto"><b>${i.info?.title || t('initializing')}</b><span>${texto}</span></span>
                ${terminado(i) ? '' : html`<button type="button" class="dl-cancelar" data-cancel="${i.id}" aria-label="${t(i.tipo === 'lote' ? 'hud_cancel_batch' : 'cancel_download')}">${X_SVG}</button>`}</li>`;
        }).join('');
        if (filas === listaDicha) return;
        listaDicha = filas;
        lista.innerHTML = filas;
        if (desplegada) medir();
    }

    async function cerrar() {
        const mio = ++turno;
        document.documentElement.style.removeProperty('--hueco-pildora');
        desplegada = false;
        clearTimeout(reloj);
        mAncho.to(PILDORA.w, { preset: MUELLES.recoger });
        mAlto.to(PILDORA.h - 6, { preset: MUELLES.recoger });
        el.dataset.fase = 'saliendo';
        await mSubida.to(-54);
        if (mio !== turno) return;
        el.hidden = true;
        delete el.dataset.fase;
    }

    async function entrar(origen) {
        const mio = ++turno;
        delete el.dataset.fase;
        el.removeAttribute('data-cerrada');
        marcador.renovar();
        if (el.hidden) {
            el.hidden = false;
            for (const [m, v] of [[mAncho, PILDORA.w], [mAlto, PILDORA.h], [mSubida, prefersReducedMotion() ? 0 : -30], [mLado, 0]]) m.jump(v);
        }
        mSubida.to(0);
        if (!origen || prefersReducedMotion()) { abrir(); return; }
        // Se tensa mientras la carátula viene de camino, y se abre al recibirla
        artes.style.opacity = '0';
        mAncho.to(TENSA.w, { preset: MUELLES.ancho });
        mAlto.to(TENSA.h, { preset: MUELLES.alto });
        await new Promise((si) => { setTimeout(si, 110); });
        if (mio !== turno) { artes.style.opacity = ''; return; }
        abrir();
        empujar(EMPUJE.ancho, EMPUJE.alto);
        setTimeout(() => { artes.style.opacity = ''; }, Math.max(0, origen - 110));
    }

    resumen.addEventListener('click', () => {
        if (!items.length) return;
        desplegada = !desplegada;
        pintar();
        if (desplegada) { clearTimeout(reloj); corta = false; medir(); } else abrir();
    });
    laX.addEventListener('click', () => onCancel(laX.dataset.cancel));
    lista.addEventListener('click', (e) => {
        const de = (n) => e.target.closest(`[data-${n}]`)?.dataset[n];
        if (de('cancel')) onCancel(de('cancel'));
        if (de('retry')) onRetry(de('retry'));
        if (de('dismiss')) onDismiss(de('dismiss'));
    });
    const fuera = (e) => { if (desplegada && !el.contains(e.target)) { desplegada = false; pintar(); abrir(); } };
    document.addEventListener('pointerdown', fuera);
    // Cada pantalla deja un hueco distinto. Se mira cuando se ve la nueva: 'vista-cambiada' llega antes
    const recolocar = () => requestAnimationFrame(() => { if (corta && items.length) medir(); });
    const pantallas = new MutationObserver(recolocar);
    for (const v of document.querySelectorAll('body, .app-view, #fullPlayer')) pantallas.observe(v, { attributeFilter: ['class'] });
    globalThis.addEventListener('resize', recolocar);

    return {
        // La luz tarda en cerrar el círculo, y luego hay que verlo cerrado
        dwell: { complete: 2300, error: 2400 },
        retener: () => desplegada,
        add(item) {
            const primera = !items.length;
            // Otra cuando ya se había cerrado el círculo: se empieza de nuevo
            if (!primera && items.every(terminado)) { el.removeAttribute('data-cerrada'); marcador.renovar(); }
            items.push(item);
            if (primera) {
                const total = Math.min((root.clientWidth || globalThis.innerWidth) - 20, 420);
                const vuelo = volarHasta({ x: ((root.clientWidth || globalThis.innerWidth) - total) / 2 + 13, y: el.offsetTop + 13 || 23, lado: 38 });
                entrar(vuelo);
            } else abrir();
            pintar();
        },
        update: pintar,
        complete() { pintar(); if (items.every(terminado)) abrir(); },
        fail() {
            pintar();
            abrir();
            if (!prefersReducedMotion()) mLado.to(0, { preset: MUELLES.lado, velocity: 620 });
        },
        remove(id) {
            items = items.filter((i) => i.id !== id);
            if (!items.length) { cerrar(); return; }
            pintar();
            medir();
        },
        destroy() {
            ++turno;
            clearTimeout(reloj);
            marcador.parar();
            document.removeEventListener('pointerdown', fuera);
            pantallas.disconnect();
            globalThis.removeEventListener('resize', recolocar);
            document.documentElement.style.removeProperty('--hueco-pildora');
            el.remove();
        },
    };
}

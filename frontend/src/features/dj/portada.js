/**
 * La página del DJ (plan 37): su portada, por dónde puede empezar y a quién
 * ponerle. Se llega tocando su tarjeta del Inicio, y es una vista como las demás:
 * con la barra de abajo, el mini reproductor y «atrás». Al ponerlo se abre lo que
 * suena, que es la pantalla de dj.js.
 */

import { caratulaDe } from '../../core/portada-generada.js';
import { html } from '../../core/html.js';
import { NavigationModule } from '../../ui/navigation.js';
import { PlayerModule } from '../player/player.js';
import { aspectoDe } from './aspecto.js';
import { abrirDj, hablarle, vestir } from './dj.js';
import { partesDeBloque, tituloDeBloque } from './frases.js';
import { SILUETA_DJ } from './logo.js';
import { puedeOir, SVG_MICRO } from './micro.js';
import { alCambiarDj, artistasDelDj, estadoDj } from './motor.js';
import { textoDj } from './textos-dj.js';
import './portada.css';

const VISTA_DJ = 'djView';
const ARTISTAS = 12;
/** Las peticiones de un toque, cada una con la luz del estilo que pone. */
const FICHAS = { favoritas: 'favoritas', tranquilo: 'tranquilo', cana: 'cana', descubrir: 'descubrir', soloMias: 'fijas' };
/** Los surcos del disco grande: [radio, desde, cuánto (de 100), color]. */
const SURCOS = [[8.3, 4, 30, 1], [8.3, 52, 22, 3], [7.5, 38, 44, 2], [6.7, 10, 24, 3], [6.7, 60, 32, 1], [5.9, 30, 50, 1], [5.1, 74, 40, 2], [5.1, 22, 18, 3]];

const pagina = () => document.getElementById(VISTA_DJ);
const aLaVista = () => NavigationModule.getCurrentView() === VISTA_DJ;
let artistas = [];
let poniendose = false;

const disco = () => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path class="djp-disco-cuerpo" d="${SILUETA_DJ}"/>
    <g class="djp-surcos">${SURCOS.map(([r, desde, largo, color]) => html`<circle cx="12.4" cy="11.3" r="${r}" pathLength="100" stroke-dasharray="${largo} ${100 - largo}" stroke-dashoffset="${-desde}" style="--s:var(--dj-${color})"/>`)}</g>
    <circle class="djp-etiqueta" cx="12.4" cy="11.3" r="3.5"/><circle class="djp-eje" cx="12.4" cy="11.3" r=".62"/></svg>`;

function ficha([pedir, tipo]) {
    const { forma, colores } = aspectoDe({ tipo });
    return html`<button type="button" class="djp-ficha" data-pedir="${pedir}" data-forma="${forma}" style="${colores.map((c, i) => `--dj-${i + 1}:${c}`).join(';')}"><span class="dj-luz" aria-hidden="true"></span><b>${textoDj(`chip_${pedir}`)}</b></button>`;
}

const deArtista = ({ nombre, cancion }) => html`<button type="button" class="djp-artista" data-artista="${nombre}"><img src="${caratulaDe(cancion)}" alt="" loading="lazy" onerror="this.src='favicon.png'"><span>${nombre}</span></button>`;

function pintarEntera() {
    pagina().innerHTML = html`
        <header class="djp-heroe" data-forma="bienvenida">
            <div class="dj-luz" aria-hidden="true"></div>
            <button type="button" class="back-btn djp-volver" data-djp="volver"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>
            <div class="djp-disco" aria-hidden="true">${disco()}<img class="djp-suena" alt="" hidden></div>
            <div class="djp-textos">
                <h1 class="djp-nombre" tabindex="-1">${textoDj('dj')}</h1>
                <p class="djp-dice"></p>
                <div class="djp-botones">
                    <button type="button" class="djp-poner" data-djp="poner"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><span></span></button>
                    <button type="button" class="djp-hablar" data-djp="hablar" ${puedeOir() ? '' : 'hidden'}>${SVG_MICRO}<span>${textoDj('hablale')}</span></button>
                </div>
                <form class="dj-pedir djp-pedir"><input type="text" id="djpPedir" placeholder="${textoDj('pide')}" aria-label="${textoDj('pide')}" maxlength="80" autocomplete="off" enterkeyhint="send"><button type="submit" class="dj-enviar" aria-label="${textoDj('pedir')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></form>
            </div>
        </header>
        <section class="djp-seccion"><h2>${textoDj('empezarPor')}</h2><div class="djp-fichas">${Object.entries(FICHAS).map(ficha)}</div></section>
        ${artistas.length > 1 ? html`<section class="djp-seccion"><h2>${textoDj('empezarCon')}</h2><div class="djp-artistas">${artistas.map(deArtista)}</div></section>` : ''}
        <button type="button" class="djp-ajustes" data-djp="ajustes"><span class="material-symbols-outlined" aria-hidden="true">settings</span>${textoDj('ajustes')}</button>`.toString();
    pagina().querySelector('.djp-pedir').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const campo = pagina().querySelector('#djpPedir');
        const texto = campo.value.trim();
        if (!texto) return;
        campo.value = '';
        campo.blur();
        empezar(texto);
    });
    pintarEstado();
}

/** Lo que cambia con el DJ: su luz, lo que dice y la carátula en la etiqueta del disco. */
function pintarEstado() {
    const heroe = pagina()?.querySelector('.djp-heroe');
    if (!heroe || !aLaVista()) return;
    const { activo, bloque } = estadoDj();
    vestir(heroe, activo ? bloque : null);
    if (!activo) heroe.dataset.forma = 'bienvenida';
    const dice = activo ? html`<strong>${textoDj('ahora')}: ${tituloDeBloque(bloque)}.</strong> ${partesDeBloque(bloque)[1]}` : html`${textoDj('presenta')}`;
    heroe.querySelector('.djp-dice').innerHTML = dice.toString();
    heroe.querySelector('.djp-poner span').textContent = textoDj(activo ? 'volver' : 'poner');
    const song = activo ? PlayerModule.cancionActual() : null;
    const etiqueta = heroe.querySelector('.djp-suena');
    etiqueta.hidden = !song;
    if (song) etiqueta.src = song.caratula || caratulaDe(song);
    pintarGiro();
}

const pintarGiro = () => pagina()?.querySelector('.djp-disco')?.toggleAttribute('data-gira', estadoDj().activo && !PlayerModule.tiempo().parado);

async function empezar(peticion = null) {
    if (poniendose) return;
    poniendose = true;
    pagina().setAttribute('aria-busy', 'true');
    try { await abrirDj({ peticion }); } finally {
        poniendose = false;
        pagina().removeAttribute('aria-busy');
    }
}

function alTocar(ev) {
    const boton = ev.target.closest('button');
    const { djp, pedir, artista } = boton?.dataset ?? {};
    if (pedir) empezar(pedir);
    else if (artista) empezar(artista);
    else if (djp === 'poner') empezar();
    else if (djp === 'hablar') hablarle();
    else if (djp === 'volver') NavigationModule.closeOverlay();
    else if (djp === 'ajustes') import('../ajustes/ajustes.js').then((m) => m.abrirAjustes('dj'));
}

let enlazada = false;
function enlazarPagina() {
    if (enlazada) return;
    enlazada = true;
    pagina().addEventListener('click', alTocar);
    for (const id of ['mainAudio', 'deckAudio']) {
        for (const ev of ['play', 'pause']) document.getElementById(id)?.addEventListener(ev, pintarGiro);
    }
    alCambiarDj(pintarEstado);
    document.addEventListener('vista-cambiada', (ev) => { if (ev.detail === VISTA_DJ) pintarEstado(); });
    document.addEventListener('idioma-cambiado', pintarEntera);
}

/** Abre la página del DJ. */
export async function abrirPortadaDj() {
    artistas = await artistasDelDj(ARTISTAS).catch(() => []);
    enlazarPagina();
    pintarEntera();
    NavigationModule.switchView(VISTA_DJ);
    pintarEstado();
    pagina().querySelector('.djp-nombre').focus({ preventScroll: true });
}

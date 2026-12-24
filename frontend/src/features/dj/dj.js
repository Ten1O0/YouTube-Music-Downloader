/**
 * La pantalla del DJ (plan 32): el estilo que suena, lo que dice, la canción,
 * «Otro estilo» y dónde pedirle algo. El trabajo lo hace motor.js; aquí solo se
 * pinta y se atienden los toques.
 *
 * Es una capa a pantalla completa, como el reproductor (en el escritorio, al
 * lado de la barra lateral). «Atrás» la cierra y la música sigue.
 *
 * Se carga aparte, al tocar la tarjeta del Inicio.
 */

import { caratulaDe } from '../../core/portada-generada.js';
import { html, seguro } from '../../core/html.js';
import { nombreDe } from '../../core/titles.js';
import { i18n } from '../../i18n/language-manager.js';
import { NavigationModule } from '../../ui/navigation.js';
import { avisar } from '../../ui/toast.js';
import { FavoritesModule } from '../favorites/store.js';
import { suenaDesdeLaNube } from '../nube/modelo.js';
import { guardarDesdeLaNube } from '../nube/puente.js';
import { PlayerModule } from '../player/player.js';
import { claveArtista } from '../radio/pick.js';
import { aspectoDe } from './aspecto.js';
import { puedeOir, SVG_MICRO } from './micro.js';
import { escucharPeticion } from './microfono.js';
import { alCambiarDj, estadoDj, otroEstilo, pedirAlDj, ponerDj } from './motor.js';
import { NoOigo } from './oir.js';
import { chipsDelDj, PETICIONES } from './peticiones.js';
import { textoDj } from './textos-dj.js';
import './luz.css';
import './dj.css';

const CAPA = 'dj';
const $ = (sel) => vista?.querySelector(sel);
let vista = null;
let abierta = false;
let reloj = 0;

const SVG = {
    abajo: seguro('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'),
    corazon: seguro('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'),
    antes: seguro('<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 6h2.2v12H6zM19 6v12l-9-6z"/></svg>'),
    luego: seguro('<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.8 6H18v12h-2.2zM5 6v12l9-6z"/></svg>'),
    poner: seguro('<svg class="dj-ico-poner" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><svg class="dj-ico-pausa" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/></svg>'),
    guardar: seguro('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>'),
    enviar: seguro('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>'),
};

/** El nombre del estilo. */
export function tituloDeBloque(b) {
    if (!b) return textoDj('dj');
    if (b.tipo === 'busqueda') return b.dato.texto.charAt(0).toUpperCase() + b.dato.texto.slice(1);
    if (b.tipo === 'cancion') return b.dato.cancion;
    if (b.tipo === 'tuyas') return b.dato.lista || textoDj(`t_${b.dato.fuente}`);
    if (['tuyasDe', 'tuyasSin'].includes(b.tipo)) return b.dato.texto.charAt(0).toUpperCase() + b.dato.texto.slice(1);
    return textoDj(b.tipo === 'hora' ? `t_${b.dato.tramo}` : `t_${b.tipo}`, b.dato);
}

/** Lo que el DJ dice de él: siempre algo que es verdad. */
export function fraseDeBloque(b) {
    if (!b) return textoDj('presenta');
    if (b.tipo.startsWith('tuyas')) return textoDj(`d_${b.tipo}`, { ...b.dato, donde: textoDj(`de_${b.dato.fuente}`, b.dato) });
    if (b.tipo !== 'artista') return textoDj(`d_${b.tipo}`, b.dato);
    // Sin nadie más en el bloque, no se promete gente parecida
    const solo = b.canciones.every((s) => claveArtista(s) === b.dato.clave);
    return textoDj(solo ? 'd_artistaSolo' : b.dato.semana >= 2 ? 'd_artistaSemana' : 'd_artista', b.dato);
}

/** Los colores y la luz del estilo, en cualquier elemento (la pantalla y la tarjeta del Inicio). */
export function vestir(el, bloque) {
    const { forma, colores } = aspectoDe(bloque ?? { tipo: 'mezcla' });
    el.dataset.forma = forma;
    colores.forEach((c, i) => el.style.setProperty(`--dj-${i + 1}`, c));
}

function montar() {
    if (vista) return;
    vista = document.createElement('section');
    vista.id = 'djVista';
    vista.className = 'dj-vista hidden';
    vista.innerHTML = html`
        <div class="dj-luz" aria-hidden="true"></div>
        <header class="dj-cabecera">
            <button type="button" class="dj-icono" data-dj="cerrar">${SVG.abajo}</button>
            <span class="dj-marca">${textoDj('dj')}</span>
            <button type="button" class="dj-icono" data-dj="ajustes"><span class="material-symbols-outlined" aria-hidden="true">settings</span></button>
        </header>
        <div class="dj-cuerpo">
            <div class="dj-estilo"><h2 class="dj-titulo" tabindex="-1"></h2><p class="dj-dice" aria-live="polite"></p></div>
            <img class="dj-caratula" alt="">
            <div class="dj-ahora">
                <div class="dj-cancion"><div class="dj-textos"><p class="dj-cancion-titulo"></p><p class="dj-cancion-artista"></p></div>
                    <button type="button" class="dj-icono dj-guardar" data-dj="guardar" hidden>${SVG.guardar}</button>
                    <button type="button" class="dj-icono dj-favorita" data-dj="favorita" aria-pressed="false">${SVG.corazon}</button></div>
                <div class="dj-progreso" aria-hidden="true"><i></i></div>
                <div class="dj-mandos">
                    <button type="button" class="dj-icono dj-mando" data-dj="anterior">${SVG.antes}</button>
                    <button type="button" class="dj-play" data-dj="play">${SVG.poner}</button>
                    <button type="button" class="dj-icono dj-mando" data-dj="siguiente">${SVG.luego}</button>
                    <button type="button" class="dj-otro" data-dj="otro"><span class="material-symbols-outlined" aria-hidden="true">shuffle</span><span class="dj-otro-texto"></span></button>
                </div>
            </div>
            <div class="dj-despues"><h3 class="dj-despues-titulo"></h3><ol class="dj-cola"></ol></div>
        </div>
        <footer class="dj-pie">
            <div class="dj-chips"></div>
            <button type="button" class="dj-escribir" data-dj="escribir"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12.5h.01M10 12.5h.01M14 12.5h.01M18 12.5h.01M8 16h8"/></svg></button>
            <div class="dj-abajo">
                <form class="dj-pedir"><input type="text" id="djPedir" placeholder=" " maxlength="80" autocomplete="off" enterkeyhint="send"><button type="submit" class="dj-enviar">${SVG.enviar}</button></form>
                <button type="button" class="dj-hablar" data-dj="hablar">${SVG_MICRO}<span class="dj-hablar-texto"></span></button>
            </div>
        </footer>`.toString();
    document.querySelector('.app-layout').append(vista);
    vista.addEventListener('click', alTocar);
    $('.dj-hablar').hidden = !puedeOir();
    $('.dj-pedir').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const campo = $('#djPedir');
        const texto = campo.value.trim();
        if (!texto) return;
        campo.value = '';
        campo.blur();
        pedir(texto);
    });
    // En el coche el campo está tras un botón: al salir de él, vuelven los estilos
    $('#djPedir').addEventListener('blur', () => setTimeout(() => vista.removeAttribute('data-escribiendo'), 150));
    for (const id of ['mainAudio', 'deckAudio']) {
        for (const ev of ['play', 'pause']) document.getElementById(id)?.addEventListener(ev, pintarPulso);
    }
    NavigationModule.registrarCapa({ id: CAPA, abierta: () => abierta, cerrar: ocultar });
    // En el escritorio la barra lateral sigue a la vista: elegir una sección recoge el DJ y va allí
    document.querySelector('.sidebar')?.addEventListener('click', (ev) => {
        const boton = ev.target.closest('[data-view], #sidebarAjustesBtn, [data-lista]');
        if (abierta && boton) irseA(boton.dataset.view);
    }, true);
    pintarTextos();
}

function pintarTextos() {
    if (!vista) return;
    vista.setAttribute('aria-label', textoDj('dj'));
    const nombres = { cerrar: i18n.t('pq_close'), ajustes: textoDj('ajustes'), favorita: i18n.t('t_favorite'), guardar: textoDj('guardar'), anterior: i18n.t('t_prev'), siguiente: i18n.t('t_next'), escribir: textoDj('pide'), hablar: textoDj('hablar') };
    for (const [k, t] of Object.entries(nombres)) $(`[data-dj="${k}"]`)?.setAttribute('aria-label', t);
    $('.dj-otro-texto').textContent = textoDj('otroEstilo');
    $('.dj-hablar-texto').textContent = textoDj('hablale');
    $('.dj-despues-titulo').textContent = textoDj('despues');
    $('.dj-chips').innerHTML = chipsDelDj().toString();
    $('#djPedir').placeholder = textoDj('pide');
    $('#djPedir').setAttribute('aria-label', textoDj('pide'));
    $('.dj-enviar').setAttribute('aria-label', textoDj('pedir'));
}

let ultimoTitulo = '';

function pintar() {
    if (!vista || !abierta) return;
    const { bloque, ocupado, activo, consejo } = estadoDj();
    const titulo = tituloDeBloque(bloque);
    vestir(vista, bloque);
    if (titulo !== ultimoTitulo) {
        ultimoTitulo = titulo;
        // El cambio de estilo se ve: el nombre entra y la luz cambia con él
        const estilo = $('.dj-estilo');
        estilo.classList.remove('dj-entra');
        void estilo.offsetWidth;
        estilo.classList.add('dj-entra');
    }
    $('.dj-titulo').textContent = titulo;
    const dice = ocupado?.clave === 'pensando' ? textoDj('pensando', ocupado) : consejo ? textoDj(consejo) : fraseDeBloque(bloque);
    if ($('.dj-dice').textContent !== dice) $('.dj-dice').textContent = dice;
    vista.toggleAttribute('aria-busy', Boolean(ocupado));
    $('[data-dj="otro"]').disabled = !activo || Boolean(ocupado);

    const song = PlayerModule.cancionActual();
    if (song) {
        const { titulo: t, artista } = nombreDe(song);
        $('.dj-cancion-titulo').textContent = t;
        $('.dj-cancion-artista').textContent = artista;
        const src = song.caratula || caratulaDe(song);
        if ($('.dj-caratula').getAttribute('src') !== src) $('.dj-caratula').src = src;
        const favorita = FavoritesModule.isFavorite(song.videoId);
        $('.dj-favorita').setAttribute('aria-pressed', String(favorita));
        const bajar = $('.dj-guardar');
        bajar.hidden = !suenaDesdeLaNube(song);
        bajar.toggleAttribute('data-aviso', Boolean(consejo) && !ocupado);
    }
    const { queue, currentIndex } = PlayerModule.getQueueState();
    $('.dj-cola').innerHTML = html`${queue.slice(currentIndex + 1, currentIndex + 4).map((s) => {
        const { titulo: t, artista } = nombreDe(s);
        return html`<li><img src="${caratulaDe(s)}" alt="" width="44" height="44" onerror="this.src='favicon.png'"><span class="dj-cola-titulo">${t}</span><span class="dj-cola-artista">${artista}</span></li>`;
    })}`.toString();
    pintarPulso();
}

/** Lo que cambia cada segundo: el botón y la barra. */
function pintarPulso() {
    if (!abierta) return;
    const { va, dura, parado } = PlayerModule.tiempo();
    vista.toggleAttribute('data-parado', parado);
    $('[data-dj="play"]').setAttribute('aria-label', textoDj(parado ? 'reproducir' : 'pausar'));
    $('.dj-progreso i').style.transform = `scaleX(${dura ? Math.min(1, va / dura) : 0})`;
}

async function pedir(texto, origen = 'texto') {
    const clave = await pedirAlDj(texto, { origen });
    if (clave) avisar(textoDj(clave, { texto }), { duracion: 3500 });
}

/**
 * Pedir hablando. La música calla mientras se escucha y, si lo pedido no la
 * cambia, sigue donde estaba.
 */
export async function hablarle() {
    if (!navigator.onLine) { avisar(textoDj('oirSinRed'), { duracion: 3500 }); return; }
    const sonaba = !PlayerModule.tiempo().parado;
    if (sonaba) PlayerModule.pause();
    try {
        const hecho = await escucharPeticion(async (texto) => ({ texto, clave: await pedirAlDj(texto, { origen: 'voz' }) }));
        if (hecho?.clave) avisar(textoDj(hecho.clave, hecho), { duracion: 4500 });
        if (hecho && !abierta && estadoDj().activo) await abrirDj();
    } catch (err) {
        if (!(err instanceof NoOigo)) throw err;
        avisar(textoDj(err.clave), { duracion: 4500 });
    } finally {
        if (sonaba && PlayerModule.tiempo().parado) PlayerModule.resume();
    }
}

/** Descarga la que suena desde la nube: pasa a ser tuya, sin cortar la música. */
async function guardarLaQueSuena() {
    const song = PlayerModule.cancionActual();
    const boton = $('.dj-guardar');
    if (!song || !suenaDesdeLaNube(song) || boton.disabled) return;
    boton.disabled = true;
    try { await guardarDesdeLaNube(song); } catch (err) { console.warn('[DJ]', err); avisar(textoDj('noGuardada'), { duracion: 3500 }); }
    boton.disabled = false;
    pintar();
}

function alTocar(ev) {
    const chip = ev.target.closest('[data-pedir]');
    if (chip) { pedir(PETICIONES[chip.dataset.pedir], 'boton'); return; }
    const accion = ev.target.closest('[data-dj]')?.dataset.dj;
    if (accion === 'cerrar') cerrarDj();
    else if (accion === 'play') PlayerModule.togglePlay();
    else if (accion === 'anterior') PlayerModule.prev();
    else if (accion === 'siguiente') PlayerModule.next();
    else if (accion === 'otro') otroEstilo();
    else if (accion === 'hablar') hablarle();
    else if (accion === 'escribir') { vista.setAttribute('data-escribiendo', ''); $('#djPedir').focus(); }
    else if (accion === 'favorita') {
        const song = PlayerModule.cancionActual();
        if (song) FavoritesModule.toggleFavorite(song, null).then(() => { PlayerModule.updateFavBtn(); pintar(); });
    } else if (accion === 'guardar') guardarLaQueSuena();
    else if (accion === 'ajustes') {
        irseA('ajustesView');
        import('../ajustes/ajustes.js').then((m) => m.abrirAjustes('dj'));
    }
}

function ocultar() {
    if (!abierta) return;
    abierta = false;
    clearInterval(reloj);
    vista.classList.add('hidden');
    document.body.classList.remove('dj-abierto');
}

export const cerrarDj = () => { ocultar(); NavigationModule.olvidarOverlay(CAPA); };

/** Se va a otra vista: su entrada del historial pasa a ser la de allí. */
function irseA(vistaNueva) {
    ocultar();
    if (vistaNueva && globalThis.history.state?.id === CAPA) globalThis.history.replaceState({ type: 'view', view: NavigationModule.getCurrentView() }, '', '');
}

/**
 * Abre el DJ: lo enciende si no lo estaba y, con `peticion` (un botón de la
 * tarjeta del Inicio), empieza por ahí.
 */
export async function abrirDj({ peticion = null } = {}) {
    montar();
    const encendido = estadoDj().activo;
    if (peticion) {
        const clave = await pedirAlDj(PETICIONES[peticion] ?? peticion, { origen: PETICIONES[peticion] ? 'boton' : 'texto' });
        if (clave) avisar(textoDj(clave, { texto: peticion }), { duracion: 3500 });
        if (!estadoDj().activo) return;
    } else if (!encendido && !(await ponerDj())) {
        avisar(textoDj('sinMusica'), { duracion: 3500 });
        return;
    }
    if (abierta) return;
    abierta = true;
    ultimoTitulo = '';
    vista.classList.remove('hidden');
    document.body.classList.add('dj-abierto');
    NavigationModule.pushOverlayState(CAPA);
    pintar();
    reloj = setInterval(pintarPulso, 500);
    $('.dj-titulo').focus({ preventScroll: true });
}

alCambiarDj(pintar);
document.addEventListener('idioma-cambiado', () => { pintarTextos(); pintar(); });
// Un corazón o una canción que pasa de la nube a la biblioteca, desde el sistema o el coche
document.addEventListener('biblioteca-pintada', pintar);

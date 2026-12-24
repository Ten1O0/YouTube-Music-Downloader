/**
 * El Inicio (plan 31): accesos rápidos, el DJ, lo último que has puesto, algo
 * por descubrir, tus playlists y lo que hace tiempo que no suena. Lo que era
 * Inicio (buscar y descargar) vive en «Añadir».
 *
 * Todo sale de lo guardado en el dispositivo, así que se pinta al momento y
 * sin conexión. Lo único que se pide es «Para descubrir»: una vez al día, con
 * la mezcla de dos canciones tuyas, y se guarda.
 *
 * modelo.js decide qué sale; aquí se pinta y se atienden los toques.
 */

import { apiBase } from '../../config/env.js';
import { caratulaDe, portadaDeListaGenerada } from '../../core/portada-generada.js';
import { html } from '../../core/html.js';
import { StorageModule } from '../../core/storage.js';
import { nombreDe } from '../../core/titles.js';
import { contarCanciones, i18n } from '../../i18n/language-manager.js';
import { NavigationModule } from '../../ui/navigation.js';
import { PRIORIDAD, tarea } from '../../ui/tareas.js';
import { deLaNube } from '../dj/bloques.js';
import { puedeOir, SVG_MICRO } from '../dj/micro.js';
import { chipsDelDj } from '../dj/peticiones.js';
import { downloadFromUrl } from '../download/download.js';
import { FavoritesModule } from '../favorites/store.js';
import { LibraryModule } from '../library/library.js';
import { CLAVE_CONTADORES } from '../player/listens.js';
import { PlayerModule } from '../player/player.js';
import { esAutomatica } from '../playlists/auto.js';
import { cargarListasAutomaticas } from '../playlists/helpers.js';
import { PlaylistModule } from '../playlists/playlists.js';
import { caratulaElegida } from '../playlists/portada.js';
import { claveArtista, elegir, juntarMezclas } from '../radio/pick.js';
import { accesosRapidos, diaLocal, haceTiempo, semillasParaDescubrir, ultimasPuestas } from './modelo.js';
import { textoInicio } from './textos-inicio.js';
import { textoDj } from '../dj/textos-dj.js';
import '../dj/luz.css';
import './inicio.css';

const $ = (id) => document.getElementById(id);
const CLAVE_RECIENTES = 'inicio_listas_recientes';
const CLAVE_DESCUBRIR = 'inicio_descubrir';
const PARA_DESCUBRIR = 6;

/** El DJ (la pantalla y su motor) se carga aparte: en reposo o al tocarlo. */
const cargarDj = () => import('../dj/dj.js');
let dj = null;

/** Lo que se ve, para encontrar la canción o la lista de un toque. */
let visto = { ultimas: [], tiempo: [], descubrir: [] };
let firma = '';
let laterales = '';

// ── Lo que se enseña ──

async function reunir() {
    const [biblioteca, listas, automaticas, contadores, escuchas, recientes, guardado] = await Promise.all([
        LibraryModule.getLibrary(), PlaylistModule.getPlaylists(), cargarListasAutomaticas(),
        StorageModule.get(CLAVE_CONTADORES).catch(() => null), StorageModule.leerEscuchas().catch(() => []),
        StorageModule.get(CLAVE_RECIENTES).catch(() => null), StorageModule.get(CLAVE_DESCUBRIR).catch(() => null),
    ]);
    const favoritas = biblioteca.filter((s) => FavoritesModule.isFavorite(s.videoId));
    const enBiblioteca = new Set(biblioteca.filter((s) => !s.nube).map((s) => s.videoId));
    return {
        biblioteca, escuchas,
        accesos: accesosRapidos({ favoritas, listas, automaticas, recientes: recientes ?? [] })
            .map((l) => (l.id === 'favorites' ? { ...l, name: i18n.t('t_favorites') } : l)),
        ultimas: ultimasPuestas(escuchas, biblioteca),
        tiempo: haceTiempo(biblioteca, contadores, Date.now()),
        listas: listas.filter((l) => l.songs?.length),
        descubrir: guardado ? { ...guardado, canciones: (guardado.canciones ?? []).map((s) => ({ ...s, tuya: enBiblioteca.has(s.videoId) })) } : null,
    };
}

// ── Pintar ──

const caratula = (s, lado) => html`<img src="${caratulaDe(s)}" alt="" width="${lado}" height="${lado}" loading="lazy" decoding="async" onerror="this.src='favicon.png'">`;

const CORAZON = html`<span class="ini-portada ini-portada-fav"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></span>`;

/** La portada de una lista: la elegida, el mosaico de sus cuatro primeras o la generada. */
function portada(l, lado) {
    if (l.id === 'favorites') return CORAZON;
    if (esAutomatica(l.id)) return html`<span class="ini-portada ini-portada-auto"><span class="material-symbols-outlined" aria-hidden="true">${l.icono}</span></span>`;
    const elegida = caratulaElegida(l, { grande: false });
    const varias = elegida ? [elegida] : l.songs.map((s) => s.thumbnail).filter(Boolean).slice(0, 4);
    if (varias.length === 4) return html`<span class="ini-portada ini-mosaico">${varias.map((c) => html`<img src="${c}" alt="" loading="lazy" decoding="async">`)}</span>`;
    return html`<span class="ini-portada"><img src="${varias[0] ?? portadaDeListaGenerada(l.id)}" alt="" width="${lado}" height="${lado}" loading="lazy" decoding="async" onerror="this.src='favicon.png'"></span>`;
}

const rapido = (l) => html`<button type="button" class="ini-rapido" data-lista="${l.id}">${portada(l, 56)}<span class="ini-rapido-nombre">${l.name}</span></button>`;

const teja = (s, de, i) => {
    const { titulo, artista } = nombreDe(s);
    return html`<button type="button" class="ini-teja" data-de="${de}" data-i="${i}"><span class="ini-portada">${caratula(s, 148)}</span><span class="ini-teja-nombre">${titulo}</span><span class="ini-teja-detalle">${artista}</span></button>`;
};

const tejaLista = (l) => html`<button type="button" class="ini-teja" data-lista="${l.id}">${portada(l, 148)}<span class="ini-teja-nombre">${l.name}</span><span class="ini-teja-detalle">${contarCanciones(l.songs.length)}</span></button>`;

const seccion = (titulo, cuerpo, { ver = '', ayuda = '' } = {}) => html`<section class="ini-seccion">
    <div class="ini-cabecera"><h2>${titulo}</h2>${ver ? html`<button type="button" class="ini-ver" data-ver="${ver}">${textoInicio('verTodo')}</button>` : ''}</div>
    ${ayuda ? html`<p class="ini-ayuda">${ayuda}</p>` : ''}${cuerpo}</section>`;

const carrusel = (hijos) => html`<div class="ini-carrusel">${hijos}</div>`;

function filaDescubrir(s, i) {
    const { titulo, artista } = nombreDe(s);
    const texto = textoInicio(s.tuya ? 'guardada' : 'guardar');
    return html`<div class="ini-fila"><button type="button" class="ini-fila-poner" data-de="descubrir" data-i="${i}">${caratula(s, 52)}<span class="ini-fila-textos"><span class="ini-teja-nombre">${titulo}</span><span class="ini-teja-detalle">${artista}</span></span></button>
        <button type="button" class="ini-mas" data-guardar="${i}" aria-label="${texto}: ${titulo}" title="${texto}" ${s.tuya ? 'disabled' : ''}><span class="material-symbols-outlined" aria-hidden="true">${s.tuya ? 'check' : 'add'}</span></button></div>`;
}

function textoDescubrir({ artistas = [] }) {
    const [a, b] = artistas;
    return b ? textoInicio('descubrirDe', { a, b }) : a ? textoInicio('descubrirDeUno', { a }) : '';
}

const tarjetaDj = () => html`<section class="ini-dj" id="inicioDj" data-forma="bienvenida" aria-label="DJ">
    <div class="dj-luz" aria-hidden="true"></div>
    <div class="ini-dj-arriba"><div class="ini-dj-textos"><h2 class="ini-dj-titulo">${textoDj('dj')}</h2><p class="ini-dj-dice">${textoDj('presenta')}</p></div>
        <button type="button" class="ini-dj-poner" data-dj-abrir aria-label="${textoDj('poner')}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button></div>
    <div class="ini-dj-abajo"><button type="button" class="ini-dj-hablar" data-dj-hablar aria-label="${textoDj('hablar')}" ${puedeOir() ? '' : 'hidden'}>${SVG_MICRO}<span>${textoDj('hablale')}</span></button>
        <div class="ini-dj-chips">${chipsDelDj()}</div></div></section>`;

const vacio = () => html`<section class="ini-vacio"><h2>${textoInicio('vacioT')}</h2><p>${textoInicio('vacioD')}</p>
    <button type="button" class="pl-action-btn primary" data-ver="anadirView">${textoInicio('vacioBoton')}</button></section>`;

/** Pinta si algo ha cambiado: volver a Inicio no hace parpadear nada. */
async function pintarInicio() {
    const cuerpo = $('inicioCuerpo');
    if (!cuerpo) return;
    const d = await reunir();
    // La barra lateral no depende de estar en Inicio
    pintarListasLaterales(d.listas);
    const nueva = JSON.stringify([i18n.currentLang, d.biblioteca.length,
        d.accesos.map((l) => [l.id, l.name, l.portada, l.songs.slice(0, 4).map((s) => s.src)]),
        [d.ultimas, d.tiempo, d.descubrir?.canciones ?? []].map((xs) => xs.map((s) => [s.src ?? s.videoId, s.track ?? s.title, s.artist, s.portada, s.tuya])),
        d.listas.map((l) => [l.id, l.name, l.portada, l.songs.length])]);
    if (nueva === firma) return;
    firma = nueva;
    visto = { ultimas: d.ultimas, tiempo: d.tiempo, descubrir: d.descubrir?.canciones ?? [] };
    if (!d.biblioteca.length) {
        cuerpo.innerHTML = vacio().toString();
        return;
    }
    cuerpo.innerHTML = html`
        ${d.accesos.length ? html`<div class="ini-rapidos">${d.accesos.map(rapido)}</div>` : ''}
        ${tarjetaDj()}
        ${d.ultimas.length ? seccion(textoInicio('ultimas'), carrusel(d.ultimas.map((s, i) => teja(s, 'ultimas', i))), { ver: 'libraryView' }) : ''}
        ${visto.descubrir.length ? seccion(textoInicio('descubrir'), html`<div class="ini-filas">${visto.descubrir.map(filaDescubrir)}</div>`, { ayuda: textoDescubrir(d.descubrir) }) : ''}
        ${d.listas.length ? seccion(textoInicio('listas'), carrusel(d.listas.slice(0, 12).map(tejaLista)), { ver: 'playlistsView' }) : ''}
        ${d.tiempo.length ? seccion(textoInicio('haceTiempo'), carrusel(d.tiempo.map((s, i) => teja(s, 'tiempo', i)))) : ''}`.toString();
    pintarTarjetaDj();
}

/** Las primeras listas, en la barra lateral del escritorio. */
function pintarListasLaterales(listas) {
    const caja = $('sidebarListas');
    if (!caja) return;
    caja.hidden = !listas.length;
    const nuevas = html`<p class="sidebar-listas-titulo">${textoInicio('listas')}</p>${listas.slice(0, 5).map((l) => html`<button type="button" class="sidebar-lista" data-lista="${l.id}">${portada(l, 32)}<span>${l.name}</span></button>`)}`.toString();
    if (nuevas !== laterales) { laterales = nuevas; caja.innerHTML = nuevas; }
}

/** La tarjeta del DJ: apagado se presenta; en marcha, lleva el estilo que suena. */
function pintarTarjetaDj() {
    const tarjeta = $('inicioDj');
    if (!tarjeta || !dj) return;
    const { activo, bloque } = dj.estadoDj();
    dj.vestir(tarjeta, activo ? bloque : null);
    if (!activo) tarjeta.dataset.forma = 'bienvenida';
    tarjeta.toggleAttribute('data-activo', activo);
    tarjeta.querySelector('.ini-dj-titulo').textContent = activo ? dj.tituloDeBloque(bloque) : textoDj('dj');
    tarjeta.querySelector('.ini-dj-dice').textContent = activo ? dj.fraseDeBloque(bloque) : textoDj('presenta');
    tarjeta.querySelector('.ini-dj-poner').setAttribute('aria-label', textoDj(activo ? 'volver' : 'poner'));
}

// ── Para descubrir ──

async function mezclaDescubrir(semilla) {
    try {
        const r = await fetch(`${apiBase()}/api/radio?semilla=${encodeURIComponent(semilla)}`);
        return r.ok ? (await r.json()).candidatas ?? [] : [];
    } catch {
        return [];
    }
}

/** Si la nube no ha contestado, no se insiste en un rato. */
const REINTENTO_MS = 10 * 60_000;
let ultimoIntento = -Infinity;

/** Una vez al día, o cuando ya tienes todas las que había. Solo con Inicio delante: si no se ve, no se pide. */
async function buscarParaDescubrir() {
    if (navigator.onLine === false || NavigationModule.getCurrentView() !== 'homeView' || Date.now() - ultimoIntento < REINTENTO_MS) return;
    const hoy = diaLocal(Date.now());
    const [guardado, biblioteca, escuchas] = await Promise.all([
        StorageModule.get(CLAVE_DESCUBRIR).catch(() => null), LibraryModule.getLibrary(), StorageModule.leerEscuchas().catch(() => []),
    ]);
    const tuyas = new Set(biblioteca.map((s) => s.videoId));
    if (guardado?.dia === hoy && guardado.canciones?.some((s) => !tuyas.has(s.videoId))) return;
    const semillas = semillasParaDescubrir(escuchas, biblioteca, Date.now());
    if (!semillas.length) return;
    ultimoIntento = Date.now();
    const mezclas = await Promise.all(semillas.map((s) => mezclaDescubrir(s.videoId)));
    const anteriores = new Set((guardado?.canciones ?? []).map((s) => s.videoId));
    const nuevas = juntarMezclas(mezclas).filter((c) => !tuyas.has(c.id));
    const opciones = { biblioteca: [], n: PARA_DESCUBRIR, conocidos: new Set(semillas.map(claveArtista)) };
    let canciones = elegir(nuevas, { ...opciones, sonadas: anteriores });
    if (canciones.length < 3) canciones = elegir(nuevas, opciones);
    if (canciones.length < 3) return;
    await StorageModule.set(CLAVE_DESCUBRIR, { dia: hoy, artistas: semillas.map((s) => nombreDe(s).artista), canciones: canciones.map(deLaNube) }).catch(() => {});
    await pintarInicio();
}

const pedirDescubrir = () => tarea(buscarParaDescubrir, { prioridad: PRIORIDAD.baja }).catch((e) => console.warn('[Inicio]', e));

async function guardarDescubierta(i, boton) {
    const s = visto.descubrir[i];
    if (!s) return;
    boton.disabled = true;
    boton.classList.add('ini-mas--bajando');
    const info = { id: s.videoId, videoId: s.videoId, title: s.title, channel: s.channel, duration: s.duration, thumbnail: s.thumbnail };
    const hecha = await downloadFromUrl(`https://www.youtube.com/watch?v=${s.videoId}`, info, {}).catch(() => null);
    boton.classList.remove('ini-mas--bajando');
    boton.disabled = Boolean(hecha);
    pintarInicio();
}

// ── Toques ──

/** Qué listas se ponen: las que más se usan suben a los accesos rápidos. */
async function apuntarLista() {
    if (NavigationModule.getCurrentView() !== 'playlistDetailView') return;
    const id = PlaylistModule.currentPlaylistId;
    if (!id || id === 'favorites' || esAutomatica(id)) return;
    const antes = (await StorageModule.get(CLAVE_RECIENTES).catch(() => null)) ?? [];
    await StorageModule.set(CLAVE_RECIENTES, [id, ...antes.filter((x) => x !== id)].slice(0, 8)).catch(() => {});
}

async function abrirElDj(peticion = null) {
    const boton = document.querySelector('.ini-dj-poner');
    boton?.classList.add('ini-dj-poner--espera');
    try {
        dj ??= await conectarDj();
        await dj.abrirDj({ peticion });
    } catch (e) {
        console.warn('[DJ]', e);
    } finally {
        document.querySelector('.ini-dj-poner')?.classList.remove('ini-dj-poner--espera');
    }
}

async function hablarConElDj() {
    dj ??= await conectarDj();
    await dj.hablarle();
}

async function conectarDj() {
    const [pantalla, motor] = await Promise.all([cargarDj(), import('../dj/motor.js')]);
    motor.alCambiarDj(pintarTarjetaDj);
    return { ...pantalla, estadoDj: motor.estadoDj };
}

function alTocar(e) {
    const el = e.target.closest('button');
    if (!el) return;
    const { lista, de, i, guardar, ver, pedir } = el.dataset;
    if (lista) PlaylistModule.openPlaylistDetail(lista);
    else if (guardar) guardarDescubierta(Number(guardar), el);
    else if (ver) NavigationModule.switchView(ver);
    else if (pedir) abrirElDj(pedir);
    else if ('djAbrir' in el.dataset) abrirElDj();
    else if ('djHablar' in el.dataset) hablarConElDj();
    else if (de && visto[de]) {
        const cola = visto[de];
        PlayerModule.play(cola[Number(i)], [...cola], Number(i));
    }
}

let turno = null;
/** Lo que cambia en segundo plano repinta con turno: nunca en mitad de un scroll. */
function repintar() {
    turno ??= tarea(async () => { turno = null; await pintarInicio(); }, { prioridad: PRIORIDAD.baja }).catch(() => { turno = null; });
}

/** Al arrancar, con la biblioteca ya leída. */
export async function iniciarInicio() {
    $('homeView')?.addEventListener('click', alTocar);
    $('sidebarListas')?.addEventListener('click', alTocar);
    document.addEventListener('vista-cambiada', (e) => { if (e.detail === 'homeView') pintarInicio().then(pedirDescubrir); });
    document.addEventListener('biblioteca-pintada', repintar);
    document.addEventListener('cola-nueva', apuntarLista);
    document.addEventListener('idioma-cambiado', () => { pintarInicio(); });
    await pintarInicio();
    // Después de arrancar: el DJ, listo para el primer toque, y lo de hoy por descubrir
    tarea(async () => { dj ??= await conectarDj(); pintarTarjetaDj(); }, { prioridad: PRIORIDAD.baja }).catch(() => {});
    setTimeout(pedirDescubrir, 2500);
}

/**
 * «Playlists para ti» (plan 36): playlists que ya existen en YouTube, elegidas
 * por los artistas que más pones. Unas son de ese artista; otras lo juntan con
 * los que se le parecen.
 *
 * Cuatro búsquedas al día por dispositivo como mucho (la nube, además, guarda
 * cada una un día para todos): YouTube nos bloquea si preguntamos demasiado.
 *
 * Una se abre en la pantalla de las listas, para verla y escucharla sin
 * añadirla. «Añadir» la deja en las tuyas sin descargar nada; con «Mantenerla al
 * día», entran solas las canciones que le pongan en YouTube.
 *
 * Se carga aparte, en un rato de calma.
 */

import { apiBase } from '../../config/env.js';
import { html } from '../../core/html.js';
import { StorageModule } from '../../core/storage.js';
import { cancionDeLista } from '../seguidas.js';
import { deLaNube } from '../dj/bloques.js';
import { completarMetadatos } from '../../core/titles.js';
import { contarCanciones, i18n } from '../../i18n/language-manager.js';
import { avisar } from '../../ui/toast.js';
import { LibraryModule } from '../library/library.js';
import { PlaylistModule } from '../playlists/playlists.js';
import { PREFIJO_YT, repartir, sigueEnYoutube, tusArtistas } from './listas-yt-modelo.js';
import { diaLocal } from './modelo.js';
import { textoInicio } from './textos-inicio.js';
import './listas-yt.css';

const CLAVE = 'inicio_listas_yt';
async function buscar(artista, parecidas) {
    try {
        const r = await fetch(`${apiBase()}/api/listas-para-ti?artista=${encodeURIComponent(artista)}${parecidas ? '&parecidas=1' : ''}`);
        return { artista, parecidas, listas: r.ok ? (await r.json()).listas ?? [] : [] };
    } catch {
        return { artista, parecidas, listas: [] };
    }
}

const REINTENTO_MS = 10 * 60_000;
let ultimoIntento = -Infinity;
let guardadas = null;

/** Las de hoy si ya se pidieron, o las del último día mientras tanto. */
export async function leerListasYt() {
    guardadas ??= await StorageModule.get(CLAVE).catch(() => null);
    return guardadas?.listas ?? [];
}

/** Una vez al día. Devuelve si hay nuevas. */
export async function buscarListasYt({ escuchas, biblioteca }) {
    await leerListasYt();
    const hoy = diaLocal(Date.now());
    if (guardadas?.dia === hoy || navigator.onLine === false || Date.now() - ultimoIntento < REINTENTO_MS) return false;
    const artistas = tusArtistas(escuchas, biblioteca, Date.now());
    if (!artistas.length) return false;
    ultimoIntento = Date.now();
    // Una de cada: del artista, de los que se le parecen…
    const busquedas = await Promise.all(artistas.map((a, i) => buscar(a, i % 2 === 1)));
    const listas = repartir(busquedas, new Set((guardadas?.listas ?? []).map((l) => l.id)));
    if (listas.length < 3) return false;
    guardadas = { dia: hoy, listas };
    await StorageModule.set(CLAVE, guardadas).catch(() => {});
    return true;
}

const cartel = (l) => html`<button type="button" class="ini-cartel" data-lista-yt="${l.id}">
    <img src="https://i.ytimg.com/vi/${l.portada}/hqdefault.jpg" alt="" loading="lazy" decoding="async">
    <span class="ini-cartel-textos"><span class="ini-cartel-nombre">${l.title}</span><span class="ini-cartel-por">${textoInicio(l.parecidas ? 'comoQuien' : 'porque', { a: l.artista })}</span></span></button>`;

export const cartelera = (listas) => html`<div class="ini-cartelera">${listas.map(cartel)}</div>`;

// ── Una abierta ──

/** id de la lista → { id, titulo, canal, videos } de esta sesión. */
const leidas = new Map();
const urlDe = (id) => `https://www.youtube.com/playlist?list=${id}`;

/** La lista con la forma de las tuyas: lo que ya tienes, tal cual; lo demás, desde la nube. */
export async function resolverListaYt(playlistId) {
    const id = playlistId.slice(PREFIJO_YT.length);
    if (!leidas.has(id)) {
        const res = await fetch(`${apiBase()}/api/playlist-info`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: urlDe(id) }),
        }).catch(() => null);
        const datos = res?.ok ? await res.json() : null;
        const videos = (datos?.videos ?? []).filter((v) => sigueEnYoutube(v) && cancionDeLista(v));
        if (!videos.length) { avisar(textoInicio('noSeAbre'), { duracion: 4000 }); return null; }
        const tarjeta = (await leerListasYt()).find((l) => l.id === id);
        leidas.set(id, { titulo: datos.title || tarjeta?.title || '', canal: tarjeta?.channel ?? '', videos });
    }
    const { titulo, canal, videos } = leidas.get(id);
    const tuyas = new Map((await LibraryModule.getLibrary()).map((s) => [s.videoId, s]));
    const songs = videos.map((v) => tuyas.get(v.id) ?? completarMetadatos(deLaNube({ ...cancionDeLista(v), thumbnail: v.thumbnail, radio: true })));
    return { id: playlistId, name: titulo, description: canal ? textoInicio('hechaPor', { a: canal }) : '', songs, isVirtual: true };
}

/** «Añadir a tus playlists», bajo los botones de la lista. */
function pintarAnadir(pl) {
    document.getElementById('ytAnadir')?.remove();
    if (!pl.id.startsWith(PREFIJO_YT)) return;
    const caja = document.createElement('div');
    caja.id = 'ytAnadir';
    caja.className = 'yt-anadir';
    caja.innerHTML = html`<button type="button" class="pl-action-btn primary yt-anadir-boton"><span class="material-symbols-outlined" aria-hidden="true">playlist_add</span><span>${textoInicio('anadir')}</span></button>
        <label class="yt-anadir-seguir"><input type="checkbox"><span>${textoInicio('alDia')}</span></label>`.toString();
    document.querySelector('#playlistDetailView .lista-botones')?.after(caja);
    caja.querySelector('button').addEventListener('click', (ev) => anadir(pl, ev.currentTarget, caja.querySelector('input').checked));
}

async function anadir(pl, boton, alDia) {
    const id = pl.id.slice(PREFIJO_YT.length);
    const { titulo, videos } = leidas.get(id);
    boton.disabled = true;
    try {
        let nueva;
        if (alDia) {
            const { seguirLista } = await import('../follows.js');
            nueva = (await seguirLista({ url: urlDe(id), titulo, videos, descargar: false }))?.localPlaylistId;
        } else {
            const [{ crearListaImportada }, { filasDeVideos }] = await Promise.all([import('../import/import.js'), import('../lista-al-descargar.js')]);
            nueva = (await crearListaImportada(filasDeVideos(videos), '', { porDefecto: titulo || i18n.t('import_default_name'), descargar: false }))?.lista.id;
            if (nueva) avisar(textoInicio('anadida', { n: contarCanciones(videos.length) }), { duracion: 4000 });
        }
        if (nueva) await PlaylistModule.openPlaylistDetail(nueva);
    } catch (e) {
        console.warn('[Playlists para ti]', e);
        avisar(textoInicio('noSeAbre'), { duracion: 4000 });
    }
    boton.disabled = false;
}

document.addEventListener('lista-abierta', (e) => pintarAnadir(e.detail));

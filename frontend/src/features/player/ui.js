/**
 * Piezas del reproductor que comparten la barra, la pantalla completa y las
 * letras: botones, carátula, fondo y barra de estado.
 */

import { nombreDe } from '../../core/titles.js';
import { pintarMarcaDj } from './marca-dj.js';
import { extractVideoId } from '../../core/utils.js';
import { FavoritesModule } from '../favorites/store.js';
import { PlaylistModule } from '../playlists/playlists.js';
import { i18n } from '../../i18n/language-manager.js';
import { NavigationModule } from '../../ui/navigation.js';
import { FALLBACK as PALETA_CASA, paletteFromImage } from '../../ui/palette.js';
import { initBarraEstado } from '../../ui/system-bars.js';
import { ajustesReproduccion, alCambiarAjustes } from './settings.js';

/** Segundos a «m:ss». */
export function formatTime(sec) {
    if (!sec || Number.isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * Escribe un texto solo si cambia. Los tiempos cambian una vez por segundo,
 * pero llegan cuatro, y escribir el mismo texto también obliga a recalcular
 * y repintar (plan 19, T13).
 */
export function ponerTexto(el, texto) {
    if (el && el.textContent !== texto) el.textContent = texto;
}

/**
 * Reproducir o pausar, en los botones de la barra y de la pantalla completa.
 * Los dos glifos están superpuestos; el CSS cruza uno con otro según
 * .is-playing (plan 09, T9). El display en línea del HTML se retira.
 */
export function pintarPlayPause(botones, playing) {
    for (const btn of botones) {
        if (!btn) continue;
        btn.querySelectorAll('.play-icon, .pause-icon').forEach((icono) => { icono.style.display = ''; });
        btn.classList.toggle('is-playing', playing);
    }
}

/** Una copia de la lista en orden aleatorio (Fisher-Yates). */
export function barajar(lista) {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    // Primero las descargadas y después las de la nube (plan 29), cada grupo
    // barajado (el orden es estable): empieza al momento y da tiempo a preparar las otras
    return copia.sort((a, b) => !!a?.nube - !!b?.nube);
}

/**
 * La barra de avance del mini reproductor y la de la pantalla completa, con
 * sus tiempos. Solo se pinta lo que se ve (plan 19, T13): nada en segundo
 * plano y, con la pantalla completa cerrada, solo la barra pequeña.
 */
export function crearAvance({ audio, fullPlayer, alTiempo }) {
    const barra = document.getElementById('playerBarProgress');
    const relleno = document.getElementById('fullPlayerSeekFill');
    const control = document.getElementById('fullPlayerSeek');
    const actual = document.getElementById('fullPlayerCurrentTime');
    const total = document.getElementById('fullPlayerDuration');
    return function updateSeekBar() {
        if (!audio.duration) return;
        // Con la app en segundo plano no se ve nada: al volver se repinta
        if (document.visibilityState === 'hidden') return;
        const width = (audio.currentTime / audio.duration) * 100;
        if (barra) barra.style.width = width + '%';
        if (fullPlayer?.classList.contains('fp-hidden')) return;
        if (relleno) relleno.style.width = width + '%';
        if (control) control.value = width;
        ponerTexto(actual, formatTime(audio.currentTime));
        ponerTexto(total, formatTime(audio.duration));
        alTiempo?.(audio.currentTime);
    };
}

export function toggleHeartButtonState(btn, active) {
    if (!btn) return;
    btn.classList.toggle('active', active);
    const svg = btn.querySelector('svg');
    if (svg) svg.style.fill = active ? 'currentColor' : 'none';
}

export function syncRepeatButtonState(btn, repeatMode) {
    if (!btn) return;
    btn.classList.toggle('active', repeatMode > 0);
    const badge = btn.querySelector('.repeat-one-badge');
    if (badge) badge.style.display = repeatMode === 2 ? 'block' : 'none';
}

export function syncFullPlayerFavoriteButton(song) {
    const fullPlayerFav = document.getElementById('fullPlayerFav');
    if (!song || !fullPlayerFav) return;
    const videoId = song.videoId || song.id || extractVideoId(song.src);
    if (!videoId) return;

    const isFav = FavoritesModule.isFavorite(videoId);
    fullPlayerFav.classList.toggle('active', isFav);
    const svg = fullPlayerFav.querySelector('svg');
    if (svg) svg.style.fill = isFav ? 'currentColor' : 'none';
}

/**
 * Fondo del reproductor con los colores de la carátula (plan 09, T11).
 * Los tres colores son @property de tipo <color>: el CSS los funde de una
 * canción a la siguiente sin necesidad de dos capas.
 */
let ultimaPaleta = PALETA_CASA;

let turnoFondo = 0;
let fondoPintado = null;

export async function pintarFondoFp(src) {
    const fondo = document.getElementById('fullPlayerBg');
    // Abrir el reproductor con la misma carátula no vuelve a escribir los
    // colores: eran recálculos de estilo justo al empezar el vuelo (plan 28, T3)
    if (!fondo || src === fondoPintado) return;
    const turno = ++turnoFondo;
    const paleta = (await paletteFromImage(src)) ?? PALETA_CASA;
    // Si mientras tanto cambió la canción, esta respuesta ya no vale
    if (turno !== turnoFondo) return;
    fondoPintado = src;
    ultimaPaleta = paleta;
    // Los mismos colores, para el fondo de la app (plan 25): se carga con la primera canción
    const ambiente = document.getElementById('fondoAmbiente');
    for (const el of [fondo, ambiente]) ['--art-c1', '--art-c2', '--art-c3'].forEach((v, i) => el?.style.setProperty(v, paleta[i]));
    ambiente?.classList.add('con-color');
    import('../../ui/ambiente.js').then((m) => m.iniciarAmbiente({ activo: () => ajustesReproduccion().fondo, alCambiar: alCambiarAjustes }))
        .catch(() => {});
    barraEstado.refrescar();
}

// Barra de estado de la APK: del color del reproductor mientras está abierto (T20)
const barraEstado = initBarraEstado({
    reproductor: document.getElementById('fullPlayer'),
    paleta: () => ultimaPaleta,
});

/** Título y artista en la barra y en la pantalla completa (también tras editarlos, plan 11 T4). */
export function pintarNombre(song) {
    const nombre = nombreDe(song);
    for (const id of ['playerTitle', 'fullPlayerTitle']) {
        const el = document.getElementById(id);
        if (el) el.textContent = nombre.titulo;
    }
    for (const id of ['playerArtist', 'fullPlayerArtist']) {
        const el = document.getElementById(id);
        if (el) el.textContent = nombre.artista || '—';
    }
    // Una canción de la radio aún sin guardar (plan 21, T3), o una que suena
    // desde la nube (plan 29): su marca y el botón para quedársela, a la vista.
    // Al guardarla deja de serlo y desaparecen
    const deRadio = !!(song?.radio || song?.desdeNube);
    document.querySelectorAll('[data-radio-marca]').forEach((el) => { el.hidden = !deRadio; });
    for (const id of ['playerBarRadioSave', 'fullPlayerRadioSave']) {
        const boton = document.getElementById(id);
        if (boton) { boton.hidden = !deRadio; boton.disabled = false; }
    }
}

export function updatePlayerUI(song, finalThumb) {
    const pThumb = document.getElementById('playerThumb');
    const fpThumb = document.getElementById('fullPlayerThumb');
    const fpBg = document.getElementById('fullPlayerBg');
    const fpSource = document.getElementById('fullPlayerSource');

    pintarNombre(song);
    if (pThumb) pThumb.src = finalThumb || '';
    if (fpThumb) fpThumb.src = finalThumb || '';
    if (fpBg) pintarFondoFp(finalThumb);
    const delDj = pintarMarcaDj(song);
    if (fpSource) {
        if (delDj) {
            fpSource.textContent = 'DJ';
        } else if (NavigationModule.currentView === 'playlists' || PlaylistModule.currentPlaylistId) {
            fpSource.textContent = PlaylistModule.currentPlaylistName || 'Playlist';
        } else {
            fpSource.textContent = i18n.t('library_title');
        }
    }
}

/** Enseña u oculta la barra del reproductor, y con ella el hueco que le deja la página. */
export function alternarBarra(barra, visible) {
    if (!barra) return;
    barra.classList.toggle('hidden', !visible);
    document.body.classList.toggle('player-active', visible);
}

/**
 * Escuchar antes una canción (búsqueda, selección de YouTube, recomendadas).
 *
 * Primero, los 30 segundos de muestra de Apple Music (nube/fragmento.js, plan
 * 42): suenan al momento y no le piden nada a YouTube. Si no hay una segura, el
 * reproductor incrustado de YouTube, que tampoco gasta descargas. Si YouTube no deja incrustarlo (errores 101 y 150, casi todos
 * los vídeos oficiales) o su API no carga, se baja en silencio a la caché de la
 * radio y suena desde ahí (escucha-cache.js, plan 24): tarda unos segundos, pero
 * después añadirla es instantáneo.
 *
 * La API del reproductor se carga la primera vez que hace falta (plan 19): se
 * precarga en reposo al aparecer resultados y, si se toca antes de que esté,
 * la vista previa empieza sola en cuanto lo está.
 *
 * En las filas de la nube (biblioteca y listas, plan 38) se queda en esas dos: ahí no se baja nada para escuchar un trozo, que cada bajada
 * es una petición más a YouTube y una de las del día.
 *
 * Quien pinta botones que se repintan se apunta con `alCambiarEscucha` y marca
 * por `videoId`: { videoId, estado: 'cargando' | 'sonando' | 'parada' }.
 */

import { html, seguro } from '../core/html.js';
import { i18n } from '../i18n/language-manager.js';
import { showStatus } from '../ui/status.js';
import { PlayerModule } from './player/player.js';
import { PRIORIDAD, tarea } from '../ui/tareas.js';
import { avisar } from '../ui/toast.js';

// ========================================
// Audio Preview (YouTube IFrame API)
// ========================================
let ytPlayer = null;

let ytPlayerReady = false;

/** La que se escucha: { videoId, boton, cancion, via: 'muestra' | 'youtube' | 'cache', audio, estado } */
let actual = null;

/** Lo que se espera a que YouTube empiece a sonar en una fila. */
const ESPERA_YOUTUBE = 8_000;

// La carga de la API (una sola vez; se reintenta si falló) y lo que se pidió antes de tenerla
let carga = null;
let alEstarListo = null;

const oyentes = new Set();

/** Avisa de cada cambio: { videoId, estado }. Devuelve cómo dejar de escuchar. */
export function alCambiarEscucha(fn) {
    oyentes.add(fn);
    return () => oyentes.delete(fn);
}

function ponerEstado(estado) {
    if (!actual) return;
    actual.estado = estado;
    // Una fila se puede haber repintado desde que se tocó: se marca la que haya ahora
    const botones = actual.soloYoutube ? document.querySelectorAll(`.fila-escuchar[data-id="${CSS.escape(actual.videoId)}"]`) : [actual.boton];
    for (const b of botones) updatePlayingUI(b, estado);
    for (const fn of oyentes) fn({ videoId: actual.videoId, estado });
}

/** Carga la API de YouTube y crea el reproductor. Promete que está listo. */
export function prepararVistaPrevia() {
    carga ??= new Promise((ok, ko) => {
        alEstarListo = ok;
        window.onYouTubeIframeAPIReady = onYouTubeIframeAPIReady;
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        script.onerror = () => {
            script.remove();
            carga = null;
            ko(new Error('No se pudo cargar la API de YouTube'));
        };
        document.head.append(script);
    });
    return carga;
}

/** Al aparecer resultados: la API, en reposo, para que el primer toque no espere. */
export function precargarVistaPrevia() {
    tarea(prepararVistaPrevia, { prioridad: PRIORIDAD.baja }).catch(() => { /* se intentará al tocar */ });
}

// Called automatically by YouTube IFrame API when ready
export function onYouTubeIframeAPIReady() {
    ytPlayer = new globalThis.YT.Player('youtubePlayer', {
        height: '1',
        width: '1',
        playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            rel: 0,
            origin: window.location.origin // standard practice for API security
        },
        events: {
            onReady: onPlayerReady,
            onStateChange: onPlayerStateChange,
            onError: onPlayerError
        }
    });
}

function onPlayerReady() {
    ytPlayerReady = true;
    alEstarListo?.();
    // Lo que se tocó mientras cargaba empieza ahora
    if (actual?.via === 'youtube' && actual.estado === 'cargando') porYoutube();
}

function onPlayerError(event) {
    console.warn('YouTube Player error:', event.data);
    if (actual?.soloYoutube) { sinPrevia(); return; }
    // Error codes: https://developers.google.com/youtube/iframe_api_reference#onError
    // 101 y 150: el dueño no deja incrustarlo. Se escucha por la caché
    if ((event.data === 150 || event.data === 101) && actual?.via === 'youtube') {
        porLaCache();
        return;
    }
    showStatus(i18n.t(event.data === 100 ? 'preview_error_not_found' : 'preview_error_generic'), 'error');
    stopPreview();
}

function onPlayerStateChange(event) {
    if (actual?.via !== 'youtube') return;
    // YT.PlayerState: 1 sonando, 0 terminada
    if (event.data === 1) ponerEstado('sonando');
    else if (event.data === 0) stopPreview();
}

/** Lo que suena en el reproductor de la app se pausa: no se pisan. */
function pausarReproductor() {
    const principal = document.getElementById('mainAudio');
    if (principal && !principal.paused) PlayerModule.pause();
}

/** La muestra de Apple Music; si no hay, o no llega a sonar, YouTube. */
async function porLaMuestra() {
    const yo = actual;
    try {
        const { fragmentoDe } = await import('./nube/fragmento.js');
        const src = await fragmentoDe(yo.cancion, i18n.currentLang);
        if (actual !== yo) return;
        if (src) {
            pausarReproductor();
            yo.audio = new Audio(src);
            yo.audio.onended = () => { if (actual === yo) stopPreview(); };
            await yo.audio.play();
            if (actual !== yo) { yo.audio.pause(); return; }
            ponerEstado('sonando');
            return;
        }
    } catch (e) {
        console.warn('[Escuchar antes] Sin muestra:', e);
    }
    if (actual !== yo) return;
    yo.audio = null;
    yo.via = 'youtube';
    porYoutube();
}

function porYoutube() {
    if (!ytPlayerReady || !ytPlayer?.loadVideoById) {
        prepararVistaPrevia().catch(() => (actual?.soloYoutube ? sinPrevia() : porLaCache()));
        return;
    }
    pausarReproductor();
    ytPlayer.loadVideoById(actual.videoId);
    ytPlayer.unMute();
    ytPlayer.setVolume(100);
    ytPlayer.playVideo();
    if (actual.soloYoutube) {
        // Aquí no hay otra vía: se espera a que suene de verdad, y si no llega se dice
        const yo = actual;
        setTimeout(() => { if (actual === yo && yo.estado === 'cargando') sinPrevia(); }, ESPERA_YOUTUBE);
        return;
    }
    // Sonando ya: si YouTube no la deja, su error la pasa a la caché
    ponerEstado('sonando');
}

/** YouTube no deja escuchar un trozo de esta: se dice, y se puede tocar para oírla entera. */
function sinPrevia() {
    stopPreview();
    import('./nube/textos-escuchar.js')
        .then(({ textoEscuchar }) => avisar(textoEscuchar('sinPrevia', i18n.currentLang), { duracion: 4000 }))
        .catch(() => {});
}

async function porLaCache() {
    const yo = actual;
    if (!yo) return;
    try { ytPlayer?.stopVideo?.(); } catch { /* sin reproductor */ }
    yo.via = 'cache';
    ponerEstado('cargando');
    try {
        const { audioParaEscuchar } = await import('./escucha-cache.js');
        const src = await audioParaEscuchar(yo.cancion);
        if (actual !== yo) return;
        if (!src) throw new Error('Sin audio');
        pausarReproductor();
        yo.audio = new Audio(src);
        yo.audio.onended = () => { if (actual === yo) stopPreview(); };
        await yo.audio.play();
        if (actual !== yo) { yo.audio.pause(); return; }
        ponerEstado('sonando');
    } catch (e) {
        if (actual !== yo) return;
        console.warn('[Escuchar antes] Tampoco por la caché:', e);
        showStatus(e?.code && e.message ? e.message : i18n.t('preview_error_restricted'), 'error');
        stopPreview();
    }
}

/**
 * Escucha antes la canción, o la para si ya sonaba. `cancion` (título, canal,
 * carátula y duración) hace falta si hay que bajarla a la caché.
 */
export function togglePreview(videoId, boton, cancion = {}, { soloYoutube = false } = {}) {
    if (!videoId) return;
    if (actual?.videoId === videoId) {
        stopPreview();
        return;
    }
    stopPreview();
    actual = { videoId, boton, cancion: { ...cancion, videoId }, via: 'muestra', audio: null, estado: null, soloYoutube };
    ponerEstado('cargando');
    porLaMuestra();
}

/** Lo mismo, con la canción: { videoId, title, channel, thumbnail, duration }. */
export const escucharAntes = (cancion, boton) => togglePreview(cancion?.videoId, boton, cancion);

const ICONOS = seguro('<svg class="music-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg><svg class="pause-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>');

/** El botón de escuchar un trozo, sobre la carátula de una canción de la nube. Si es la que suena, ya sale sonando. */
export function botonDeEscucha({ videoId }) {
    if (!videoId) return '';
    const estado = actual?.videoId === videoId ? actual.estado : '';
    const clase = { sonando: 'playing', cargando: 'cargando' }[estado] ?? '';
    return html`<button type="button" class="library-item-btn fila-escuchar ${clase}" data-id="${videoId}" title="${i18n.t('t_preview')}" aria-label="${i18n.t('t_preview')}">${ICONOS}</button>`;
}

export const escucharFila = (song, boton) => togglePreview(song.videoId, boton, song, { soloYoutube: true });

// Al salir de la pantalla no se queda sonando algo que ya no se ve
document.addEventListener('vista-cambiada', () => { if (actual?.soloYoutube) stopPreview(); });

export function stopPreview() {
    const antes = actual;
    if (!antes) return;
    ponerEstado('parada');
    actual = null;
    if (antes.via === 'youtube') {
        try { ytPlayer?.stopVideo?.(); } catch { /* sin reproductor */ }
    } else if (antes.audio) {
        antes.audio.pause();
        antes.audio.removeAttribute('src');
    }
}

// Si empieza a sonar el reproductor de la app, la escucha previa se calla
document.getElementById('mainAudio')?.addEventListener('play', () => stopPreview());

function updatePlayingUI(boton, estado) {
    if (!boton) return;
    const sonando = estado === 'sonando';
    boton.classList.toggle('playing', sonando);
    boton.classList.toggle('cargando', estado === 'cargando');
    boton.setAttribute('aria-busy', String(estado === 'cargando'));
    const musicIcon = boton.querySelector('.music-icon');
    const pauseIcon = boton.querySelector('.pause-icon');
    if (musicIcon) musicIcon.style.display = sonando ? 'none' : 'block';
    if (pauseIcon) pauseIcon.style.display = sonando ? 'block' : 'none';
}

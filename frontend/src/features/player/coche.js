/**
 * El puente con el servicio de Android que atiende al coche (plan 30):
 * Android Auto, el Bluetooth y los auriculares.
 *
 * Con la app abierta suena la web, y lo que se elige en la pantalla del coche
 * llega aquí. Con la app cerrada suena el reproductor de respaldo del servicio,
 * que necesita saber qué sonaba: por eso se le guarda la cola. Al abrir la app,
 * la web sigue por donde iba el respaldo.
 */

import { gananciaSonoridad } from '../../core/loudness.js';
import { alEscribir, StorageModule } from '../../core/storage.js';
import { LibraryModule } from '../library/library.js';
import { ajustesReproduccion, alCambiarAjustes } from './settings.js';

/** Lo que se guarda de la cola: va por el puente nativo en cada canción, así que no entera. */
export const ANTERIORES = 20;
export const SIGUIENTES = 100;
const ESPERA_MS = 300;
const CAMPOS = ['src', 'title', 'channel', 'track', 'artist', 'localPath', 'portada', 'localThumbnailPath', 'localCaratulaPath', 'duration'];

const paraElCoche = (song, igualar) => ({
    ...Object.fromEntries(CAMPOS.filter((k) => song[k]).map((k) => [k, song[k]])),
    ganancia: igualar ? gananciaSonoridad(song.loudness) : 1,
});

/**
 * El trozo de cola que se le guarda al servicio: unas pocas de antes, la que
 * suena, las de «a continuación» y las que siguen. Sin las que no tienen audio
 * en el móvil (la nube), salvo que sea la que suena.
 */
export function ventanaDeCola({ cola, indice, siguientes = [], repetir = 0, igualar = true }) {
    const actual = cola[indice];
    if (!actual) return null;
    const conAudio = (s) => Boolean(s?.src && s.localPath);
    const antes = cola.slice(Math.max(0, indice - ANTERIORES), indice).filter(conAudio);
    const despues = [...siguientes, ...cola.slice(indice + 1, indice + 1 + SIGUIENTES)].filter(conAudio);
    return {
        src: actual.src,
        canciones: [...antes, actual, ...despues].map((s) => paraElCoche(s, igualar)),
        indice: antes.length,
        repetir,
    };
}

/** Las canciones del coche, con todo lo que la biblioteca sabe de ellas. */
export function conLaBiblioteca(canciones, biblioteca) {
    const porSrc = new Map(biblioteca.map((s) => [s.src, s]));
    return canciones.map((c) => porSrc.get(c.src) ?? c);
}

/**
 * Al arrancar la APK, con la biblioteca ya leída. Se carga aparte: en la web no
 * hace falta.
 */
export async function iniciarCoche(PlayerModule) {
    const servicio = globalThis.Capacitor?.Plugins?.MediaSession;
    if (!servicio?.guardarCola) return;

    // La cola se guarda cuando cambia, agrupando los cambios seguidos
    let espera = null;
    const apuntar = () => {
        clearTimeout(espera);
        espera = setTimeout(() => {
            const { queue, nextQueue, currentIndex } = PlayerModule.getQueueState();
            const { igualar, reanudar } = ajustesReproduccion();
            const ventana = ventanaDeCola({
                cola: queue, indice: currentIndex, siguientes: nextQueue, repetir: PlayerModule.getRepeatMode(), igualar,
            });
            if (ventana) servicio.guardarCola({ ...ventana, reanudar }).catch((e) => console.warn('[Coche] Cola:', e));
        }, ESPERA_MS);
    };
    PlayerModule.alCambiarCola(apuntar);
    alCambiarAjustes(apuntar);
    // Lo que ya suene: este módulo se carga aparte y puede llegar después del primer toque
    apuntar();

    /** Lo elegido en la pantalla del coche, o lo que traía el reproductor de respaldo. */
    async function ponerCola({ canciones, indice = 0, posicion = 0, sonando = true }) {
        if (!canciones?.length) return;
        const cola = conLaBiblioteca(canciones, await LibraryModule.getLibrary());
        await PlayerModule.play(cola[indice] ?? cola[0], cola, indice, { desde: posicion, parado: !sonando });
    }
    await servicio.setActionHandler({ action: 'ponercola' }, ponerCola);
    // Lo que sonaba con la app cerrada sigue aquí. Sin esperarlo: trae la letra y tarda
    const relevo = await servicio.tomarRelevo();
    if (relevo?.canciones?.length) ponerCola(relevo).catch((e) => console.warn('[Coche] Relevo:', e));

    // Las favoritas, donde el servicio puede leerlas
    const guardarFavoritas = (lista) => {
        const ids = (lista ?? []).map((f) => f?.id || f?.videoId).filter(Boolean).map(String);
        return globalThis.Capacitor?.Plugins?.Filesystem?.writeFile({
            path: 'favoritos_backup_v1.json', data: JSON.stringify(ids), directory: 'DATA', encoding: 'utf8',
        }).catch((e) => console.debug('[Coche] Favoritas:', e));
    };
    alEscribir('favorites', guardarFavoritas);
    await guardarFavoritas(await StorageModule.get('favorites').catch(() => []));
}

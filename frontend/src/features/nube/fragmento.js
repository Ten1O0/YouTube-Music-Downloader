/**
 * Los 30 segundos de muestra de una canción, del catálogo público de Apple Music
 * (plan 42). Suenan en medio segundo y no le piden nada a YouTube, que en la app
 * no deja sonar su reproductor incrustado y en la web casi nunca con los vídeos
 * oficiales. El dispositivo le manda a Apple el artista y el título.
 *
 * Solo vale si es la misma canción: se compara con las reglas de importar listas
 * (import/score.js), así que un directo o un remix que no se ha pedido no cuela.
 */

import { completarMetadatos, nombreDe } from '../../core/titles.js';
import { PROBABLE, puntuar } from '../import/score.js';

const ESPERA_MS = 4_000;
/** De los 40 puntos del título: por debajo es otra canción del mismo artista. */
const TITULO_MINIMO = 30;
const PAISES = { es: 'ES', en: 'US', fr: 'FR', de: 'DE', pt: 'PT', zh: 'TW' };

/** Una fila de la búsqueda trae el título de YouTube entero («Artista - Canción (Official Video)»). */
const conNombre = (c) => nombreDe(c?.track ? c : completarMetadatos({ ...c }));

/** La muestra de esa canción entre los resultados de Apple, o null si ninguna es segura. Pura. */
export function elegirFragmento(cancion, resultados) {
    const { titulo, extra, artista } = conNombre(cancion);
    if (!artista) return null;
    const origen = { titulo: extra ? `${titulo} (${extra})` : titulo, artista, duracionMs: Number(cancion.duration) * 1000 || 0 };
    let mejor = null, puntos = PROBABLE - 1;
    for (const r of resultados ?? []) {
        if (!/^https:\/\/[a-z0-9.-]+\.apple\.com\//.test(r?.previewUrl ?? '')) continue;
        const p = puntuar(origen, { title: r.trackName, track: r.trackName, artist: r.artistName, channel: r.artistName, duration: r.trackTimeMillis / 1000, verificado: true });
        if (p.puntos > puntos && p.detalle.titulo >= TITULO_MINIMO && p.detalle.artista) [mejor, puntos] = [r.previewUrl, p.puntos];
    }
    return mejor;
}

const vistos = new Map();

/** Dirección de la muestra, o null si no hay, no se está seguro o no hay red. */
export async function fragmentoDe(cancion, idioma = 'es') {
    const { titulo, artista } = conNombre(cancion);
    if (!titulo || !artista) return null;
    if (vistos.has(cancion.videoId)) return vistos.get(cancion.videoId);
    const pide = new URLSearchParams({ term: `${artista} ${titulo}`.slice(0, 200), media: 'music', entity: 'song', limit: '10', country: PAISES[idioma] ?? 'US' });
    try {
        const res = await fetch(`https://itunes.apple.com/search?${pide}`, { signal: AbortSignal.timeout(ESPERA_MS), credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!res.ok) return null;
        const url = elegirFragmento(cancion, (await res.json()).results);
        vistos.set(cancion.videoId, url);
        return url;
    } catch {
        return null;
    }
}

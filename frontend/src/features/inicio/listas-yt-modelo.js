/** «Playlists para ti» (plan 36): qué se busca y qué se enseña. Sin DOM ni red: se prueba en Node. */

import { nombreDe } from '../../core/titles.js';
import { claveEscucha } from '../player/listens.js';
import { claveArtista } from '../radio/pick.js';

const POR_ARTISTA = 2;
const ARTISTAS = 4;
const DIAS = 60 * 24 * 60 * 60 * 1000;
/** Se abren en la pantalla de las listas como una automática más: no se editan ni se guardan. */
export const PREFIJO_YT = 'auto:yt:';

/** Los vídeos borrados o privados siguen en la lista de YouTube, pero sin título: no se pueden oír. Pura. */
export const sigueEnYoutube = (v) => Boolean(v?.title) && !/^\[(deleted|private) video\]$/i.test(v.title);

/** Tus artistas de estos dos meses, por cuánto suenan; sin bastantes, los que más canciones tienen. Pura. */
export function tusArtistas(escuchas, biblioteca, ahora, n = ARTISTAS) {
    const porClave = new Map((biblioteca ?? []).map((s) => [claveEscucha(s), s]));
    const puntos = new Map();
    const sumar = (s, cuanto) => {
        const clave = s && claveArtista(s);
        const { artista } = s ? nombreDe(s) : {};
        if (!clave || !artista) return;
        const a = puntos.get(clave) ?? { artista, puntos: 0 };
        a.puntos += cuanto;
        puntos.set(clave, a);
    };
    for (const s of biblioteca ?? []) sumar(s, 0.1);
    for (const e of escuchas ?? []) if (e.t > ahora - DIAS) sumar(porClave.get(e.clave), 1);
    return [...puntos.values()].sort((a, b) => b.puntos - a.puntos).slice(0, n).map((a) => a.artista);
}

/**
 * Lo que se enseña: dos de cada búsqueda, intercaladas, para que no salgan
 * seguidas las del mismo artista. Sin repetir ni las que ya vio ayer, si hay
 * otras. `busquedas`: [{ artista, parecidas, listas }]. Pura.
 */
export function repartir(busquedas, anteriores = new Set()) {
    const vistas = new Set();
    const de = busquedas.map(({ artista, parecidas, listas }) => {
        const unicas = (listas ?? []).filter((l) => l?.id && !vistas.has(l.id) && vistas.add(l.id));
        const frescas = unicas.filter((l) => !anteriores.has(l.id));
        return [...frescas, ...unicas.filter((l) => anteriores.has(l.id))].slice(0, POR_ARTISTA).map((l) => ({ ...l, artista, parecidas }));
    });
    return Array.from({ length: POR_ARTISTA }, (_, i) => de.map((x) => x[i]).filter(Boolean)).flat();
}

/**
 * El Inicio (plan 31): qué sale en cada sección. Sin DOM ni red: se prueba en
 * Node. Nada de listas de relleno: una sección sin bastante que enseñar no sale.
 */

import { claveEscucha } from '../player/listens.js';
import { claveArtista } from '../radio/pick.js';

const DIA = 24 * 60 * 60 * 1000;
export const ACCESOS = 6;
export const ULTIMAS = 10;
const MINIMO_FILA = 3;
const DIAS_SIN_SONAR = 45;

const suena = (s) => s?.src && !s.unavailable;

/** Los accesos de arriba: Favoritos, las listas que más se tocan y las automáticas. Pura. */
export function accesosRapidos({ favoritas = [], listas = [], automaticas = [], recientes = [] } = {}) {
    const puesto = (l) => { const i = recientes.indexOf(l.id); return i < 0 ? Infinity : i; };
    const propias = listas.filter((l) => l.songs?.length)
        .sort((a, b) => (puesto(a) - puesto(b)) || (Date.parse(b.updatedAt ?? b.createdAt ?? '') || 0) - (Date.parse(a.updatedAt ?? a.createdAt ?? '') || 0));
    const auto = (id) => automaticas.find((l) => l.id === id);
    const salida = [
        favoritas.length ? { id: 'favorites', songs: favoritas } : null,
        propias[0], auto('auto:recent'), propias[1], auto('auto:top'), propias[2], propias[3], propias[4],
    ].filter(Boolean);
    return salida.slice(0, ACCESOS);
}

/** Lo último que ha sonado, sin repetir, de lo que sigue en la biblioteca. Pura. */
export function ultimasPuestas(escuchas, biblioteca, n = ULTIMAS) {
    const porClave = new Map((biblioteca ?? []).filter(suena).map((s) => [claveEscucha(s), s]));
    const vistas = new Set();
    const salida = [];
    for (const e of [...(escuchas ?? [])].sort((a, b) => b.t - a.t)) {
        const s = porClave.get(e.clave);
        if (!s || vistas.has(e.clave)) continue;
        vistas.add(e.clave);
        salida.push(s);
        if (salida.length === n) break;
    }
    return salida;
}

/** Las que pusiste varias veces y llevan más de mes y medio calladas; la que más echas de menos, primero. Pura. */
export function haceTiempo(biblioteca, contadores, ahora, n = ULTIMAS) {
    const c = (s) => contadores?.[claveEscucha(s)];
    const salida = (biblioteca ?? [])
        .filter((s) => suena(s) && !s.nube && (c(s)?.n ?? 0) >= 2 && Date.parse(c(s).ultima ?? '') < ahora - DIAS_SIN_SONAR * DIA)
        .sort((a, b) => c(b).n - c(a).n)
        .slice(0, n);
    return salida.length >= MINIMO_FILA ? salida : [];
}

/**
 * De qué dos canciones partir para descubrir: la más puesta este mes de los dos
 * artistas que más suenan. Sin escuchas, las dos últimas descargas. Pura.
 */
export function semillasParaDescubrir(escuchas, biblioteca, ahora) {
    const porClave = new Map((biblioteca ?? []).filter((s) => suena(s) && s.videoId).map((s) => [claveEscucha(s), s]));
    const cuenta = new Map();
    for (const e of escuchas ?? []) {
        if (e.t < ahora - 30 * DIA || !porClave.has(e.clave)) continue;
        cuenta.set(e.clave, (cuenta.get(e.clave) ?? 0) + 1);
    }
    const orden = [
        ...[...cuenta].sort((a, b) => b[1] - a[1]).map(([k]) => porClave.get(k)),
        ...[...porClave.values()].sort((a, b) => (Date.parse(b.addedAt ?? '') || 0) - (Date.parse(a.addedAt ?? '') || 0)),
    ];
    const elegidas = [];
    for (const s of orden) {
        if (elegidas.some((x) => claveArtista(x) === claveArtista(s))) continue;
        elegidas.push(s);
        if (elegidas.length === 2) break;
    }
    return elegidas;
}

/** El día, para cambiar lo que se descubre una vez al día y no en cada visita. */
export const diaLocal = (ms) => new Date(ms).toLocaleDateString('en-CA');

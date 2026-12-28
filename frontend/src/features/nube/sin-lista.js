/**
 * Qué canciones de la nube ya no sostiene ninguna lista, y cómo se dice (plan
 * 42). Puro: lo usa sueltas.js.
 */

import { esNube } from '../sync/fusion.js';

export const TEXTOS_SUELTAS = {
    es: { conLista: { one: 'Playlist eliminada, con 1 canción de la nube', other: 'Playlist eliminada, con {n} canciones de la nube' }, hay: { one: '1 no está en ninguna playlist', other: '{n} no están en ninguna playlist' }, quitar: 'Quitar' },
    en: { conLista: { one: 'Playlist deleted, with 1 cloud song', other: 'Playlist deleted, with {n} cloud songs' }, hay: { one: "1 isn't in any playlist", other: "{n} aren't in any playlist" }, quitar: 'Remove' },
    fr: { conLista: { one: 'Playlist supprimée, avec 1 titre du cloud', other: 'Playlist supprimée, avec {n} titres du cloud' }, hay: { one: "1 n'est dans aucune playlist", other: '{n} ne sont dans aucune playlist' }, quitar: 'Retirer' },
    de: { conLista: { one: 'Playlist gelöscht, mit 1 Song aus der Cloud', other: 'Playlist gelöscht, mit {n} Songs aus der Cloud' }, hay: { one: '1 ist in keiner Playlist', other: '{n} sind in keiner Playlist' }, quitar: 'Entfernen' },
    pt: { conLista: { one: 'Playlist eliminada, com 1 música da nuvem', other: 'Playlist eliminada, com {n} músicas da nuvem' }, hay: { one: '1 não está em nenhuma playlist', other: '{n} não estão em nenhuma playlist' }, quitar: 'Remover' },
    zh: { conLista: { one: '歌单已删除，连同 1 首云端歌曲', other: '歌单已删除，连同 {n} 首云端歌曲' }, hay: { one: '1 首不在任何歌单中', other: '{n} 首不在任何歌单中' }, quitar: '移除' },
};

const idsDe = (listas) => new Set((listas ?? []).flatMap((l) => (l.songs ?? []).map((s) => s?.videoId)));

/** Las de la nube que se van con `lista`: ni en las listas que quedan, ni favoritas. Pura. */
export function seVanConLista(lista, { biblioteca, quedan, esFavorita }) {
    const suyas = idsDe([lista]), otras = idsDe(quedan);
    return biblioteca.filter((s) => esNube(s) && suyas.has(s.videoId) && !otras.has(s.videoId) && !esFavorita(s.videoId));
}

/** Las de la nube que ya no sostiene nada. `descargadas`: las que alguna vez se bajaron, aquí o en otro dispositivo. Pura. */
export function cancionesSueltas({ biblioteca, listas, esFavorita, descargadas }) {
    const enListas = idsDe(listas);
    return biblioteca.filter((s) => esNube(s) && !enListas.has(s.videoId) && !esFavorita(s.videoId) && !descargadas.has(s.videoId));
}

/**
 * Textos del Inicio (plan 31). Van aparte de las traducciones: el castellano de
 * estas viaja en el código de arranque, que no tiene sitio.
 */

import { i18n } from '../../i18n/language-manager.js';

export const TEXTOS_INICIO = {
    es: {
        ultimas: 'Lo último que has puesto',
        descubrir: 'Para descubrir',
        descubrirDe: 'Se parecen a {a} y a {b}, y no las tienes.',
        descubrirDeUno: 'Se parecen a {a}, y no las tienes.',
        listas: 'Tus playlists',
        haceTiempo: 'Hace tiempo que no las pones',
        verTodo: 'Ver todo',
        guardar: 'Guardar en tu biblioteca',
        guardada: 'Ya está en tu biblioteca',
        vacioT: 'Aquí irá tu música',
        vacioD: 'Busca una canción o trae una lista de otra app. Con unas cuantas, el DJ podrá empezar a ponerlas.',
        vacioBoton: 'Añadir música',
    },
    en: {
        ultimas: 'Recently played',
        descubrir: 'To discover',
        descubrirDe: 'Similar to {a} and {b}, and you don’t have them.',
        descubrirDeUno: 'Similar to {a}, and you don’t have them.',
        listas: 'Your playlists',
        haceTiempo: 'You haven’t played these in a while',
        verTodo: 'See all',
        guardar: 'Save to your library',
        guardada: 'Already in your library',
        vacioT: 'Your music will live here',
        vacioD: 'Search for a song or bring a playlist from another app. With a few, the DJ can start playing them.',
        vacioBoton: 'Add music',
    },
    fr: {
        ultimas: 'Écoutés récemment',
        descubrir: 'À découvrir',
        descubrirDe: 'Proches de {a} et de {b}, et tu ne les as pas.',
        descubrirDeUno: 'Proches de {a}, et tu ne les as pas.',
        listas: 'Tes playlists',
        haceTiempo: 'Ça fait longtemps que tu ne les as pas mis',
        verTodo: 'Tout voir',
        guardar: 'Garder dans ta bibliothèque',
        guardada: 'Déjà dans ta bibliothèque',
        vacioT: 'Ta musique sera ici',
        vacioD: 'Cherche un titre ou importe une playlist d’une autre app. Avec quelques titres, le DJ pourra se lancer.',
        vacioBoton: 'Ajouter de la musique',
    },
    de: {
        ultimas: 'Zuletzt gehört',
        descubrir: 'Zum Entdecken',
        descubrirDe: 'Ähnlich wie {a} und {b}, und du hast sie noch nicht.',
        descubrirDeUno: 'Ähnlich wie {a}, und du hast sie noch nicht.',
        listas: 'Deine Playlists',
        haceTiempo: 'Lange nicht mehr gehört',
        verTodo: 'Alle anzeigen',
        guardar: 'In deiner Bibliothek speichern',
        guardada: 'Schon in deiner Bibliothek',
        vacioT: 'Hier kommt deine Musik hin',
        vacioD: 'Such einen Song oder hol eine Playlist aus einer anderen App. Mit ein paar Songs kann der DJ loslegen.',
        vacioBoton: 'Musik hinzufügen',
    },
    pt: {
        ultimas: 'Tocadas recentemente',
        descubrir: 'Para descobrir',
        descubrirDe: 'Parecidas com {a} e {b}, e você não tem.',
        descubrirDeUno: 'Parecidas com {a}, e você não tem.',
        listas: 'Suas playlists',
        haceTiempo: 'Faz tempo que você não toca',
        verTodo: 'Ver tudo',
        guardar: 'Salvar na sua biblioteca',
        guardada: 'Já está na sua biblioteca',
        vacioT: 'Sua música vai ficar aqui',
        vacioD: 'Busque uma música ou traga uma playlist de outro app. Com algumas, o DJ já pode começar.',
        vacioBoton: 'Adicionar música',
    },
    zh: {
        ultimas: '最近播放',
        descubrir: '发现新歌',
        descubrirDe: '与 {a} 和 {b} 相似，而你还没有。',
        descubrirDeUno: '与 {a} 相似，而你还没有。',
        listas: '你的歌单',
        haceTiempo: '好久没听了',
        verTodo: '查看全部',
        guardar: '保存到音乐库',
        guardada: '已在音乐库中',
        vacioT: '你的音乐会在这里',
        vacioD: '搜索一首歌，或从其他应用导入歌单。有了几首歌，DJ 就能开始播放。',
        vacioBoton: '添加音乐',
    },
};

/** Un texto en el idioma de la interfaz (si no está, en castellano), con sus huecos rellenos. */
export function textoInicio(clave, valores = {}, idioma = i18n.currentLang) {
    const texto = (TEXTOS_INICIO[idioma] ?? TEXTOS_INICIO.es)[clave] ?? TEXTOS_INICIO.es[clave] ?? clave;
    return texto.replace(/\{(\w+)\}/g, (_, k) => String(valores[k] ?? ''));
}

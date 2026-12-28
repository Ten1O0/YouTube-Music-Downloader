/** Lo que dice el aviso en cada etapa de una descarga (plan 40), en los seis idiomas. */

import { i18n } from '../../i18n/language-manager.js';

export const TEXTOS_MARCHA = {
    es: { preparar: 'Buscando en YouTube', bajar: 'Descargando', convertir: 'Preparando el audio', recoger: 'Guardando' },
    en: { preparar: 'Looking on YouTube', bajar: 'Downloading', convertir: 'Preparing the audio', recoger: 'Saving' },
    fr: { preparar: 'Recherche sur YouTube', bajar: 'Téléchargement', convertir: 'Préparation de l’audio', recoger: 'Enregistrement' },
    de: { preparar: 'Suche auf YouTube', bajar: 'Wird heruntergeladen', convertir: 'Audio wird vorbereitet', recoger: 'Wird gespeichert' },
    pt: { preparar: 'A procurar no YouTube', bajar: 'A transferir', convertir: 'A preparar o áudio', recoger: 'A guardar' },
    zh: { preparar: '正在 YouTube 上查找', bajar: '正在下载', convertir: '正在准备音频', recoger: '正在保存' },
};

export const textoDeMarcha = (fase, idioma = i18n.currentLang) => (TEXTOS_MARCHA[idioma] ?? TEXTOS_MARCHA.es)[fase] ?? '';

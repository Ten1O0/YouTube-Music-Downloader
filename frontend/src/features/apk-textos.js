/**
 * Textos de la segunda ventana del aviso de versión nueva (apk.js): al decir
 * que no, se recuerda que actualizar no borra canciones, listas ni ajustes.
 *
 * Viven aquí y no en las traducciones porque el castellano de estas va en el
 * código de arranque, que no tiene sitio; este fichero solo lo carga apk.js,
 * que se carga aparte. Un test comprueba que ningún idioma se deja un texto.
 */
export const TEXTOS_TRANQUILO = {
    es: {
        titulo: 'No perderás nada al actualizar',
        mensaje: 'Tus canciones, tus listas y toda tu configuración se quedan tal cual. Solo ganas: la app irá más fluida y tendrás las novedades de esta versión.',
        si: 'Sí, actualizar',
        no: 'No quiero actualizar',
    },
    en: {
        titulo: "You won't lose anything by updating",
        mensaje: 'Your songs, playlists and all your settings stay exactly as they are. You only gain: the app runs smoother and you get everything new in this version.',
        si: 'Yes, update',
        no: "I don't want to update",
    },
    fr: {
        titulo: 'Tu ne perdras rien en mettant à jour',
        mensaje: 'Tes titres, tes playlists et tous tes réglages restent tels quels. Tu n’as qu’à y gagner : l’app sera plus fluide et tu auras les nouveautés de cette version.',
        si: 'Oui, mettre à jour',
        no: 'Je ne veux pas mettre à jour',
    },
    de: {
        titulo: 'Beim Update geht nichts verloren',
        mensaje: 'Deine Titel, Playlists und alle Einstellungen bleiben genau so, wie sie sind. Du gewinnst nur: Die App läuft flüssiger und du bekommst alle Neuerungen dieser Version.',
        si: 'Ja, aktualisieren',
        no: 'Ich möchte nicht aktualisieren',
    },
    pt: {
        titulo: 'Não vais perder nada ao atualizar',
        mensaje: 'As tuas músicas, playlists e todas as definições ficam exatamente como estão. Só ganhas: a app fica mais fluida e tens as novidades desta versão.',
        si: 'Sim, atualizar',
        no: 'Não quero atualizar',
    },
    zh: {
        titulo: '更新不会丢失任何内容',
        mensaje: '你的歌曲、歌单和所有设置都会原样保留。更新只有好处：应用运行更流畅，还能获得此版本的全部新功能。',
        si: '好的，更新',
        no: '我不想更新',
    },
};

/** Los textos de esa ventana en el idioma de la interfaz; si no está, en castellano. */
export const textosTranquilo = (idioma) => TEXTOS_TRANQUILO[idioma] ?? TEXTOS_TRANQUILO.es;

/** Los de actualizar dentro de la app (apk-instalar.js, plan 39). */
export const TEXTOS_INSTALAR = {
    es: {
        bajando: 'Descargando… {hecho} de {total}',
        empezando: 'Descargando…',
        cancelar: 'Cancelar',
        lista: 'Confirma la instalación en la ventana de Android. La primera vez te pedirá permitir que esta app instale aplicaciones.',
        instalar: 'Instalar',
        fallo: 'No se ha podido descargar. Comprueba la conexión y vuelve a intentarlo.',
        noValida: 'La descarga no ha llegado bien. Prueba desde la web.',
        reintentar: 'Reintentar',
        web: 'Descargar desde la web',
    },
    en: {
        bajando: 'Downloading… {hecho} of {total}',
        empezando: 'Downloading…',
        cancelar: 'Cancel',
        lista: "Confirm the installation in Android's window. The first time, it will ask you to let this app install apps.",
        instalar: 'Install',
        fallo: "It couldn't be downloaded. Check your connection and try again.",
        noValida: "The download didn't arrive properly. Try from the website.",
        reintentar: 'Try again',
        web: 'Download from the website',
    },
    fr: {
        bajando: 'Téléchargement… {hecho} sur {total}',
        empezando: 'Téléchargement…',
        cancelar: 'Annuler',
        lista: 'Confirme l’installation dans la fenêtre d’Android. La première fois, il te demandera d’autoriser cette app à installer des applications.',
        instalar: 'Installer',
        fallo: 'Le téléchargement a échoué. Vérifie ta connexion et réessaie.',
        noValida: 'Le fichier n’est pas arrivé correctement. Essaie depuis le site.',
        reintentar: 'Réessayer',
        web: 'Télécharger depuis le site',
    },
    de: {
        bajando: 'Wird heruntergeladen… {hecho} von {total}',
        empezando: 'Wird heruntergeladen…',
        cancelar: 'Abbrechen',
        lista: 'Bestätige die Installation im Android-Fenster. Beim ersten Mal musst du dieser App erlauben, Apps zu installieren.',
        instalar: 'Installieren',
        fallo: 'Der Download hat nicht geklappt. Prüfe deine Verbindung und versuche es noch einmal.',
        noValida: 'Der Download ist nicht richtig angekommen. Versuche es über die Website.',
        reintentar: 'Noch einmal versuchen',
        web: 'Von der Website herunterladen',
    },
    pt: {
        bajando: 'A transferir… {hecho} de {total}',
        empezando: 'A transferir…',
        cancelar: 'Cancelar',
        lista: 'Confirma a instalação na janela do Android. Da primeira vez, vai pedir-te que permitas que esta app instale aplicações.',
        instalar: 'Instalar',
        fallo: 'Não foi possível transferir. Verifica a ligação e tenta de novo.',
        noValida: 'A transferência não chegou bem. Tenta a partir do site.',
        reintentar: 'Tentar de novo',
        web: 'Transferir a partir do site',
    },
    zh: {
        bajando: '正在下载… {hecho} / {total}',
        empezando: '正在下载…',
        cancelar: '取消',
        lista: '请在 Android 的窗口中确认安装。首次安装时，系统会请你允许此应用安装应用。',
        instalar: '安装',
        fallo: '下载失败。请检查网络连接后重试。',
        noValida: '下载的文件不完整。请从网页下载。',
        reintentar: '重试',
        web: '从网页下载',
    },
};

export const textosInstalar = (idioma) => TEXTOS_INSTALAR[idioma] ?? TEXTOS_INSTALAR.es;

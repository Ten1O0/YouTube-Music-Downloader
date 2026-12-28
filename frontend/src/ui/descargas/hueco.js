/**
 * El hueco de la cabecera del móvil donde se recoge la píldora de descargas:
 * entre el título de la pantalla y el engranaje (plan 42).
 */

/** Lo que mide el engranaje: la píldora, igual de alta, y sin sitio se queda en un círculo como él. */
export const LADO = 46;
const ANCHA = 116;
const AIRE = 8;

/** Dónde acaba, por la derecha, el texto del título grande de la pantalla. */
function finDelTitulo() {
    const titulo = document.querySelector('.app-view:not(.hidden) > .view-header .view-title');
    if (!titulo?.offsetParent) return 0;
    const texto = document.createRange();
    texto.selectNodeContents(titulo);
    return texto.getBoundingClientRect().right;
}

/** Ancho de la píldora recogida, y cuánto se aparta del centro. */
export function huecoDeCabecera(pantalla) {
    // El reproductor y el DJ llevan lo suyo en el centro, y su botón de la derecha es más estrecho
    if (document.querySelector('#fullPlayer:not(.fp-hidden), .dj-abierto')) {
        return { w: LADO, h: LADO, lado: pantalla / 2 - 64 - LADO / 2 };
    }
    // En Ajustes no hay engranaje: su sitio es para la píldora
    const enAjustes = document.querySelector('#ajustesView:not(.hidden)');
    const derecha = pantalla - 20 - (enAjustes ? 0 : LADO + AIRE);
    const w = derecha - finDelTitulo() - AIRE >= ANCHA ? ANCHA : LADO;
    return { w, h: LADO, lado: derecha - w / 2 - pantalla / 2 };
}

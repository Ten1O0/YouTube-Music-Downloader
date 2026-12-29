/**
 * Los montajes del README: qué capturas van juntas y con qué marco. El fondo es
 * transparente y los marcos llevan un filo gris, que se distingue tanto sobre el
 * blanco como sobre el casi negro de GitHub.
 */

const movil = (img, estilo = '') => `<div class="movil" style="${estilo}"><img src="${img}"></div>`;
const ventana = (img, estilo = '') => `<div class="ventana" style="${estilo}"><i><b></b><b></b><b></b></i><img src="${img}"></div>`;
const radio = (img) => `<div class="radio"><img src="${img}"></div>`;

export const MONTAJES = {
    portada: (de) => `<div class="solape">${ventana(de('pc-inicio'), 'width:1560px')}${movil(de('movil-reproductor'), 'width:350px;position:absolute;right:2px;bottom:2px')}</div>`,
    anadir: (de) => `<div class="fila">${['movil-buscar', 'movil-lista', 'movil-importar', 'movil-listas'].map((n) => movil(de(n))).join('')}</div>`,
    escuchar: (de) => `<div class="fila">${['movil-reproductor', 'movil-letra', 'movil-cola', 'movil-biblioteca'].map((n) => movil(de(n))).join('')}</div>`,
    dj: (de) => `<div class="solape izquierda">${ventana(de('pc-dj'), 'width:1560px;margin-left:auto')}${movil(de('movil-dj-pagina'), 'width:350px;position:absolute;left:2px;bottom:2px')}</div>`,
    lista: (de) => ventana(de('pc-lista'), 'width:100%'),
    coche: (de) => `<div class="fila">${['coche-inicio', 'coche-reproductor'].map((n) => radio(de(n))).join('')}</div>`,
    anio: (de) => `<div class="fila">${['anio-abre', 'anio-cancion', 'anio-animal', 'anio-final'].map((n) => movil(de(n))).join('')}</div>`,
};

export const pagina = (montaje, leer) => `<!doctype html><style>
    * { box-sizing: border-box; margin: 0; }
    html, body { background: transparent; }
    #montaje { width: 1760px; padding: 2px; }
    img { display: block; width: 100%; }
    .fila { display: flex; gap: 36px; }
    .fila > * { flex: 1; }
    .solape { position: relative; padding-bottom: 56px; }
    .movil { padding: 9px; border-radius: 52px; background: #15171a; box-shadow: 0 0 0 2px #565c64; }
    .movil img { border-radius: 43px; }
    .ventana { border-radius: 16px; overflow: hidden; background: #1b1e22; box-shadow: 0 0 0 2px #565c64; }
    .ventana i { display: flex; gap: 10px; padding: 13px 18px; }
    .ventana b { width: 13px; height: 13px; border-radius: 50%; background: #4a5058; }
    .radio { padding: 18px 18px 18px; border-radius: 26px; background: #15171a; box-shadow: 0 0 0 2px #565c64; }
    .radio img { border-radius: 10px; }
</style><div id="montaje">${montaje(leer)}</div>`;

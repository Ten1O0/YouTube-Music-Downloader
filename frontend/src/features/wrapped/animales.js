/**
 * Qué animal eres (plan 35). Ocho, según tres costumbres: de noche o de día, lo
 * de siempre o cosas nuevas, y entre semana o el fin de semana.
 *
 * Los ojos son dos discos del año, que gira la escena; aquí va la cabeza. El
 * dibujo tiene el origen entre los dos ojos, y el cuerpo sigue hacia abajo
 * porque encima se escribe.
 */

import { html, seguro } from '../../core/html.js';

/** A partir de aquí cuenta como «de noche», «las de siempre» y «de fin de semana» (tres de siete días son el 43 %). */
export const CORTES = { noche: 50, fiel: 35, finde: 46 };

/** `ojos`: separación al centro y radio. `clara`: su fondo pide letra oscura. */
export const ANIMALES = {
    buho: {
        fondo: '#1C4A3E', ojos: { dx: 80, r: 78 },
        dibujo: '<path d="M-600 1700V240Q-260 -10 -156 -108L-88 -70Q0 -106 88 -70L156 -108Q260 -10 600 240V1700z" fill="#0F2E27"/><path d="M0 18l24 36-24 44-24-44z" fill="#FF7A3D"/>',
    },
    lobo: {
        fondo: '#2746E8', ojos: { dx: 78, r: 44 },
        dibujo: '<path d="M-600 1700V420Q-260 250 -172 90L-196 -190L-86 -104Q0 -132 86 -104L196 -190L172 90Q260 250 600 420V1700z" fill="#111B57"/><path d="M-176 -146L-104 -92Q-140 -70 -152 -40zM176 -146L104 -92Q140 -70 152 -40z" fill="#5B78FF"/><path d="M0 -30Q44 60 54 120Q30 168 0 168T-54 120Q-44 60 0 -30z" fill="#DCE3FF"/><path d="M-25 112Q0 98 25 112Q18 138 0 144Q-18 138 -25 112z" fill="#15110E"/>',
    },
    gato: {
        fondo: '#6B34A8', ojos: { dx: 84, r: 62 },
        dibujo: '<path d="M-600 1700V430Q-250 260 -184 110Q-204 20 -176 -186L-62 -112Q0 -126 62 -112L176 -186Q204 20 184 110Q250 260 600 430V1700z" fill="#1D0F2E"/><path d="M-158 -138L-88 -92Q-132 -70 -150 -30zM158 -138L88 -92Q132 -70 150 -30z" fill="#FF8FB8"/><path d="M-20 78H20L0 102z" fill="#FF8FB8"/><path d="M0 102V120M0 120Q-20 142 -42 126M0 120Q20 142 42 126M-74 98L-186 80M-74 114L-186 122M74 98L186 80M74 114L186 122" fill="none" stroke="#F4EDE4" stroke-width="5" stroke-linecap="round"/>',
    },
    mapache: {
        fondo: '#5E7290', ojos: { dx: 80, r: 46 },
        dibujo: '<path d="M-600 1700V430Q-260 260 -186 90Q-196 -30 -150 -90Q-176 -180 -110 -164Q-74 -156 -62 -126Q0 -142 62 -126Q74 -156 110 -164Q176 -180 150 -90Q196 -30 186 90Q260 260 600 430V1700z" fill="#1B2433"/><path d="M-160 -52Q-80 -112 0 -58Q80 -112 160 -52Q80 -86 26 -14L0 30L-26 -14Q-80 -86 -160 -52z" fill="#E4EAF3"/><path d="M-168 64Q-120 88 -44 44L0 22L44 44Q120 88 168 64Q120 172 0 172T-168 64z" fill="#E4EAF3"/><path d="M-26 88Q0 74 26 88Q20 116 0 122Q-20 116 -26 88z" fill="#15110E"/>',
    },
    perro: {
        fondo: '#FFB627', clara: true, ojos: { dx: 72, r: 42 },
        dibujo: '<path d="M-600 1700V450Q-250 290 -160 130Q-172 -40 -120 -104Q0 -168 120 -104Q172 -40 160 130Q250 290 600 450V1700z" fill="#5A2413"/><path d="M-112 -112Q-196 -108 -206 40Q-206 128 -164 128Q-128 118 -128 20zM112 -112Q196 -108 206 40Q206 128 164 128Q128 118 128 20z" fill="#34120A"/><path d="M0 -112Q22 -20 40 34Q82 60 72 112Q56 154 0 154T-72 112Q-82 60 -40 34Q-22 -20 0 -112z" fill="#F4DCC0"/><path d="M-34 60Q0 42 34 60Q28 96 0 102Q-28 96 -34 60z" fill="#15110E"/><path d="M-20 134H20V160Q20 184 0 184T-20 160z" fill="#FF4B5C"/>',
    },
    oso: {
        fondo: '#FF7A3D', clara: true, ojos: { dx: 74, r: 36 },
        dibujo: '<circle cx="-134" cy="-116" r="52" fill="#4A1F0A"/><circle cx="134" cy="-116" r="52" fill="#4A1F0A"/><circle cx="-134" cy="-116" r="25" fill="#C98A5B"/><circle cx="134" cy="-116" r="25" fill="#C98A5B"/><path d="M-600 1700V420Q-280 280 -186 130Q-206 -40 -120 -114Q0 -180 120 -114Q206 -40 186 130Q280 280 600 420V1700z" fill="#4A1F0A"/><ellipse cy="92" rx="82" ry="66" fill="#E9C39B"/><path d="M-34 62Q0 44 34 62Q26 92 0 98Q-26 92 -34 62z" fill="#15110E"/><path d="M0 98V116M0 116Q-18 134 -36 122M0 116Q18 134 36 122" fill="none" stroke="#15110E" stroke-width="6" stroke-linecap="round"/>',
    },
    mono: {
        fondo: '#35C2A5', clara: true, ojos: { dx: 62, r: 44 },
        dibujo: '<circle cx="-172" cy="6" r="54" fill="#3A1A10"/><circle cx="172" cy="6" r="54" fill="#3A1A10"/><circle cx="-172" cy="6" r="29" fill="#E3A878"/><circle cx="172" cy="6" r="29" fill="#E3A878"/><path d="M-600 1700V440Q-260 290 -160 130Q-186 -60 -104 -124Q-40 -166 14 -142Q24 -178 52 -176Q40 -152 46 -138Q88 -130 104 -124Q186 -60 160 130Q260 290 600 440V1700z" fill="#3A1A10"/><path d="M0 -58Q-46 -96 -96 -60Q-136 -14 -102 44Q-124 164 0 168Q124 164 102 44Q136 -14 96 -60Q46 -96 0 -58z" fill="#E3A878"/><path d="M-12 74h1M12 74h1" stroke="#3A1A10" stroke-width="11" stroke-linecap="round"/><path d="M-50 112Q0 150 50 112" fill="none" stroke="#3A1A10" stroke-width="8" stroke-linecap="round"/>',
    },
    zorro: {
        fondo: '#8FE3C4', clara: true, ojos: { dx: 78, r: 40 },
        dibujo: '<path d="M-600 1700V440Q-260 290 -176 100L-190 -190L-74 -106Q0 -126 74 -106L190 -190L176 100Q260 290 600 440V1700z" fill="#A8330F"/><path d="M-170 -146L-98 -96Q-138 -70 -150 -30zM170 -146L98 -96Q138 -70 150 -30z" fill="#3B1206"/><path d="M-176 74Q-104 40 -50 62Q-20 76 0 134Q20 76 50 62Q104 40 176 74Q130 168 0 172Q-130 168 -176 74z" fill="#FFF1E3"/><path d="M-24 116Q0 102 24 116Q18 140 0 146Q-18 140 -24 116z" fill="#15110E"/>',
    },
};

/** El animal que toca. Pura. */
export function animalDe({ noche, fiel, finde }) {
    const cual = [noche >= CORTES.noche, fiel >= CORTES.fiel, finde >= CORTES.finde].map(Number).join('');
    return { 110: 'buho', 111: 'lobo', 100: 'gato', 101: 'mapache', '010': 'perro', '011': 'oso', '000': 'mono', '001': 'zorro' }[cual];
}

/** Dónde va la bolita de un eje: el corte, en el centro, para que diga lo mismo que el animal. Pura. */
export const enEje = (valor, corte) => (valor < corte ? (valor / corte) * 50 : 50 + ((valor - corte) / (100 - corte)) * 50);

/** El SVG de un animal, colocado con los ojos en (x, y) y a `escala`. */
export const dibujoDe = (cual, { x, y, escala }) => html`<g transform="translate(${x} ${y}) scale(${escala})">${seguro(ANIMALES[cual].dibujo)}</g>`;

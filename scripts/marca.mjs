/**
 * El logo de Disco y todos sus iconos (plan 46).
 *
 *     node scripts/marca.mjs
 *
 * «DISCO», con un disco que habla de última letra: el bocadillo del DJ con los
 * surcos de colores de «Tu año en la música». Las letras son
 * Anybody (850, ancho 112) pasada a trazos: el logo no depende de ninguna
 * fuente. De aquí salen los iconos de la web, los de Android, la pantalla de
 * arranque y la imagen que se ve al compartir la dirección. El logo que lleva
 * index.html dentro es el mismo: test_marca.mjs comprueba que no se separan.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SILUETA_DJ } from '../frontend/src/features/dj/logo.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RES = path.join(RAIZ, 'mobile/android/app/src/main/res');

export const AMARILLO = '#FFC421';
export const TINTA = '#15110E';
const NOCHE = '#0A0C0A';

/** D, I, S y C, con la línea base en y = 0 y un cuerpo de 100. */
export const LETRAS = 'M4.6 0H47.4Q63.1 0 70 -7.8Q77 -15.5 77 -33.8Q77 -52.1 70.1 -59.8Q63.1 -67.5 47.4 -67.5H4.6ZM27.3 -15.1V-52.4H41.5Q48.1 -52.4 51.2 -49.4Q54.3 -46.5 54.3 -33.8Q54.3 -21.1 51.2 -18.1Q48.1 -15.1 41.5 -15.1ZM86 0H108.6V-67.5H86ZM155.5 0.3Q175.4 0.3 183.5 -6Q191.6 -12.4 191.6 -22.5Q191.6 -31.3 185.5 -34.9Q179.4 -38.5 162.1 -41.1Q152.7 -42.4 146.5 -43.5Q140.3 -44.5 140.3 -48Q140.3 -50.6 144.5 -51.8Q148.6 -53.1 154.7 -53.1Q160.2 -53.1 164.5 -51.5Q168.8 -49.9 168.8 -44H191.6Q191.6 -54.6 183.1 -61.4Q174.7 -68.2 155 -68.2Q135.2 -68.2 126.9 -61.9Q118.5 -55.6 118.5 -45.8Q118.5 -36.8 124.9 -32.9Q131.2 -28.9 147.7 -26.4Q157.4 -25.1 163.4 -24Q169.4 -23 169.4 -19.7Q169.4 -16.9 165.3 -15.8Q161.1 -14.7 155.3 -14.7Q149.5 -14.7 145.3 -16.4Q141.2 -18 141.2 -24H118.5Q118.5 -12.8 126.7 -6.2Q135 0.3 155.5 0.3ZM234.8 0.4Q255.7 0.4 263.5 -8.3Q271.2 -17 271.2 -27.7H248.1Q248.1 -20.2 244.5 -17.5Q240.8 -14.7 234.6 -14.7Q228.1 -14.7 224 -18Q219.9 -21.2 219.9 -33.9Q219.9 -46.6 224 -49.8Q228.2 -53 234.6 -53Q240.9 -53 244.5 -50.3Q248.1 -47.7 248.1 -40.1H271.2Q271.2 -51 263.5 -59.6Q255.7 -68.2 234.8 -68.2Q214.1 -68.2 205.5 -59.1Q196.8 -50.1 196.8 -33.9Q196.8 -17.8 205.5 -8.7Q214.1 0.4 234.8 0.4Z';

/** El disco del DJ, de un solo color: para lo que Android tiñe. El agujero y el brillo giran al revés que la silueta: así valen con cualquier regla de relleno, también la de Android. */
export const SILUETA = `${SILUETA_DJ}M12.4 8.7a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2ZM13.76 4.89A6.55 6.55 0 0 1 18.81 9.94L17.54 10.21A5.25 5.25 0 0 0 13.49 6.16Z`;

const redondo = (n) => +n.toFixed(3);
const [X, Y] = [12.4, 11.3];
const circulo = (r) => `M${redondo(X - r)} ${Y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const arco = (r, desde, hasta) => {
    const [x1, y1, x2, y2] = [desde, hasta].flatMap((g) => [X + r * Math.cos(g * Math.PI / 180), Y + r * Math.sin(g * Math.PI / 180)]).map(redondo);
    return `M${x1} ${y1}A${r} ${r} 0 ${hasta - desde > 180 ? 1 : 0} 1 ${x2} ${y2}`;
};

// Los surcos de «Tu año en la música»: radio, de qué grado a qué grado y color
const [ROSA, MENTA] = ['#FF8FB8', '#8FE3C4'];
const SURCOS = [[8, -150, 20, AMARILLO], [8, 40, 120, ROSA], [6.6, -60, 130, MENTA], [6.6, 160, 270, AMARILLO], [5.2, -190, -20, ROSA], [5.2, 20, 110, MENTA]];

/**
 * El disco, en su caja de 24, por capas. Sobre claro o amarillo es negro. Sobre
 * oscuro no se vería: el bocadillo va en amarillo y el vinilo, dentro, encoge
 * lo justo para que el surco de fuera no toque el borde.
 */
export function capas(oscuro) {
    const k = oscuro ? 0.93 : 1;
    return [
        { d: SILUETA_DJ, relleno: oscuro ? AMARILLO : TINTA },
        ...(oscuro ? [{ d: circulo(8.6), relleno: TINTA }] : []),
        ...SURCOS.map(([r, a, b, trazo]) => ({ d: arco(redondo(r * k), a, b), trazo, grueso: redondo(0.95 * k) })),
        { d: circulo(redondo(2.9 * k)), relleno: AMARILLO },
        { d: circulo(0.8), relleno: TINTA },
    ];
}
const enSvg = (c) => (c.trazo
    ? `<path fill="none" stroke="${c.trazo}" stroke-width="${c.grueso}" stroke-linecap="round" d="${c.d}"/>`
    : `<path fill="${c.relleno}" d="${c.d}"/>`);

/** «DISCO»: las letras, y el disco de última. */
export const CAJA = '4.6 -71.5 346.2 76.4';
export const trazos = (oscuro) => `<path fill="${oscuro ? AMARILLO : TINTA}" d="${LETRAS}"/><g transform="translate(266.7 -79.2) scale(3.875)">${capas(oscuro).map(enSvg).join('')}</g>`;
const logo = (oscuro) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${CAJA}">${trazos(oscuro)}</svg>\n`;

// El centro del dibujo, con el pico, no es el del disco
const CENTRO = [12.1, 11.85];
const disco = (lado, ancho, alto, oscuro) => {
    const e = lado / 24;
    return `<g transform="translate(${ancho / 2 - CENTRO[0] * e} ${alto / 2 - CENTRO[1] * e}) scale(${e})">${capas(oscuro).map(enSvg).join('')}</g>`;
};

/** Un icono: el disco sobre un fondo. `dibujo` es lo que ocupa la caja del disco. */
function icono({ ancho, alto = ancho, fondo, dibujo, radio = 0 }) {
    const lienzo = fondo ? `<rect width="${ancho}" height="${alto}" rx="${radio}" fill="${fondo}"/>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}">${lienzo}${disco(dibujo, ancho, alto, fondo === NOCHE)}</svg>`;
}

/** El disco como vector de Android, en un lienzo de `lienzo` con el dibujo de `lado`. */
const vector = (nota, lienzo, lado, dibujo) => {
    const e = lado / 24;
    return `<?xml version="1.0" encoding="utf-8"?>
<!-- ${nota} Lo genera scripts/marca.mjs (plan 46). -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${lienzo}dp"
    android:height="${lienzo}dp"
    android:viewportWidth="${lienzo}"
    android:viewportHeight="${lienzo}">
    <group
        android:scaleX="${+e.toFixed(4)}"
        android:scaleY="${+e.toFixed(4)}"
        android:translateX="${+(lienzo / 2 - CENTRO[0] * e).toFixed(3)}"
        android:translateY="${+(lienzo / 2 - CENTRO[1] * e).toFixed(3)}">
${dibujo.map((c) => `        <path
${c.trazo ? `            android:strokeColor="${c.trazo}"
            android:strokeWidth="${c.grueso}"
            android:strokeLineCap="round"` : `            android:fillColor="${c.relleno}"`}
            android:pathData="${c.d}" />`).join('\n')}
    </group>
</vector>
`;
};

async function generar() {
    const { chromium } = await import('@playwright/test');
    const navegador = await chromium.launch();
    const page = await navegador.newPage();
    const pintar = async (svg, ancho, alto, destino) => {
        await page.setViewportSize({ width: ancho, height: alto });
        await page.setContent(`<style>*{margin:0}svg{display:block}</style>${svg}`);
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        await page.screenshot({ path: destino, omitBackground: true });
    };
    const cuadrado = (lado, destino, opciones) => pintar(icono({ ancho: lado, fondo: AMARILLO, dibujo: lado * 0.84, ...opciones }), lado, lado, destino);
    const publico = path.join(RAIZ, 'frontend/public');

    // La web
    fs.writeFileSync(path.join(publico, 'disco.svg'), logo(true));
    fs.writeFileSync(path.join(publico, 'disco-tinta.svg'), logo(false));
    // La cabecera del README: el logo sobre su amarillo, igual en el tema claro y en el oscuro
    fs.writeFileSync(path.join(RAIZ, 'docs/capturas/cabecera.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 330"><rect width="1200" height="330" rx="28" fill="${AMARILLO}"/><svg x="240" y="86" width="720" height="158" viewBox="${CAJA}">${trazos(false)}</svg></svg>\n`);
    await cuadrado(512, path.join(publico, 'favicon.png'), { radio: 118 });
    // Sin esquinas y con más aire: cada sistema lo recorta a su manera
    await cuadrado(512, path.join(publico, 'icono-recortable.png'), { dibujo: 512 * 0.68 });

    // Android: los vectores, y en PNG lo que no llega a Android 8
    const UN_COLOR = [{ d: SILUETA, relleno: '#FFFFFFFF' }];
    const escribir = (nombre, texto) => fs.writeFileSync(path.join(RES, 'drawable', nombre), texto);
    escribir('ic_launcher_disco.xml', vector('El dibujo del icono adaptable, dentro de la zona segura de 66 dp.', 108, 62, capas(false)));
    escribir('ic_launcher_monochrome.xml', vector('Icono temático de Android 13+: el sistema lo tiñe con el color del fondo de pantalla.', 108, 58, UN_COLOR));
    escribir('ic_notificacion.xml', vector('Icono pequeño de la notificación, la pantalla de bloqueo y las islas. Android solo usa la silueta.', 24, 24, UN_COLOR));
    escribir('splash_icon.xml', vector('Pantalla de arranque de Android 12+: el sistema lo pinta a 240 dp y lo recorta en un círculo de 160 dp.', 240, 120, capas(true)));
    for (const [densidad, lado] of Object.entries({ ldpi: 36, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
        await cuadrado(lado, path.join(RES, `mipmap-${densidad}`, 'ic_launcher.png'), { radio: lado * 0.2 });
        await cuadrado(lado, path.join(RES, `mipmap-${densidad}`, 'ic_launcher_round.png'), { radio: lado / 2, dibujo: lado * 0.74 });
    }
    const arranque = { mdpi: [320, 480], ldpi: [240, 320], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
    const pantallas = Object.entries(arranque).flatMap(([d, [corto, largo]]) => ['', '-night'].flatMap((n) => [
        [`drawable-port${n}-${d}`, corto, largo], [`drawable-land${n}-${d}`, d === 'ldpi' ? 320 : largo, d === 'ldpi' ? 240 : corto],
    ]));
    for (const [carpeta, ancho, alto] of [...pantallas, ['drawable', 320, 480], ['drawable-night', 320, 240]]) {
        await pintar(icono({ ancho, alto, fondo: NOCHE, dibujo: Math.min(ancho, alto) * 0.34 }), ancho, alto, path.join(RES, carpeta, 'splash.png'));
    }
    await cuadrado(1024, path.join(RAIZ, 'mobile/assets/icon.png'), {});
    await pintar(icono({ ancho: 1024, fondo: NOCHE, dibujo: 350 }), 1024, 1024, path.join(RAIZ, 'mobile/assets/splash.png'));

    // La tarjeta al compartir la dirección (plan 21). En JPEG: WhatsApp no pinta SVG
    const letra = fs.readFileSync(path.join(RAIZ, 'frontend/src/fonts/plus-jakarta-sans-latin.woff2')).toString('base64');
    await page.setViewportSize({ width: 1200, height: 630 });
    await page.setContent(`<style>
        @font-face { font-family: Jakarta; font-weight: 200 800; src: url(data:font/woff2;base64,${letra}); }
        body { margin: 0; height: 630px; box-sizing: border-box; padding: 0 90px; background: ${AMARILLO}; color: ${TINTA}; display: flex; flex-direction: column; justify-content: center; }
        svg { width: 1020px; }
        p { margin: 58px 0 0; font: 600 40px/1.3 Jakarta; letter-spacing: -.01em; }
    </style>${logo(false)}<p>Tu música de YouTube, también sin conexión.</p>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(publico, 'og.jpg'), type: 'jpeg', quality: 88 });

    await navegador.close();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await generar();

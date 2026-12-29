/**
 * El logo de Disco (plan 46). Está escrito en varios sitios (dentro de
 * index.html, en un SVG y en los vectores de Android): todos salen de
 * scripts/marca.mjs y aquí se comprueba que siguen siendo el mismo.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { leer } from './fuentes.mjs';
import { AMARILLO, CAJA, SILUETA, capas, trazos } from '../../scripts/marca.mjs';

const RES = 'mobile/android/app/src/main/res';

test('el logo de index.html es el de scripts/marca.mjs', () => {
    const html = leer('frontend/index.html');
    assert.ok(html.includes(`<symbol id="logoDisco" viewBox="${CAJA}">${trazos(true)}</symbol>`));
    assert.equal(html.match(/href="#logoDisco"/g).length, 2, 'la barra lateral y el título de Inicio');
    assert.ok(leer('frontend/public/disco.svg').includes(trazos(true)));
});

test('Android dibuja el mismo disco, sobre el mismo amarillo; donde solo cabe un color, la silueta', () => {
    const dibujos = {
        ic_launcher_disco: capas(false).map((c) => c.d), splash_icon: capas(true).map((c) => c.d),
        ic_launcher_monochrome: [SILUETA], ic_notificacion: [SILUETA],
    };
    for (const [nombre, trazos] of Object.entries(dibujos)) {
        const xml = leer(`${RES}/drawable/${nombre}.xml`);
        assert.deepEqual([...xml.matchAll(/android:pathData="([^"]+)"/g)].map((m) => m[1]), trazos, nombre);
    }
    assert.ok(leer(`${RES}/values/ic_launcher_background.xml`).includes(AMARILLO));
});

test('los iconos del manifest existen y miden lo que dicen', () => {
    const { icons } = JSON.parse(leer('frontend/public/manifest.json'));
    assert.deepEqual(icons.map((i) => i.purpose), ['any', 'maskable']);
    for (const { src, sizes } of icons) {
        const png = fs.readFileSync(`frontend/public${src}`);
        assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
    }
});

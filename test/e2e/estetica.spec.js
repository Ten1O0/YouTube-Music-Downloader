/**
 * Red de seguridad visual (plan 19, T1): capturas de referencia de todas las
 * pantallas, a 390 px (móvil) y a 1280 px (escritorio), con datos fijos.
 *
 * El plan 19 cambia *cómo* se pinta la app, nunca *lo que* se ve: cada tarea
 * termina con estas capturas iguales. Si una sale distinta, la tarea no está
 * hecha. Para rehacer una referencia a propósito (un cambio visual pedido):
 *
 *     npx playwright test estetica --update-snapshots
 *
 * Datos fijos: una biblioteca de 12 canciones (3 en la nube) y 2 listas,
 * sembradas en IndexedDB; las miniaturas y la letra, servidas desde aquí; el
 * audio, 20 s de silencio, en pausa al principio. Las animaciones de CSS se
 * congelan en la captura y se espera a que los muelles se asienten.
 */

import fs from 'node:fs';
import { test, expect } from '@playwright/test';

const MINIATURA = fs.readFileSync('test/e2e/ficheros/miniatura.jpg');
const LETRA = [
    '[00:00.00] Primera línea de la letra',
    '[00:05.00] Segunda línea, la que suena',
    '[00:10.00] Tercera línea de prueba',
    '[00:15.00] Cuarta línea para ver el desenfoque',
    '[00:20.00] Quinta y última',
].join('\n');

const ARTISTAS = ['Aurora Norte', 'Bruma', 'Cala Verde', 'Duna'];
const id = (i) => `estetica${String(i).padStart(3, '0')}`;
const CANCIONES = Array.from({ length: 12 }, (_, i) => ({
    src: i < 9 ? `idb://${id(i)}` : `nube://${id(i)}`,
    ...(i < 9 ? {} : { nube: true }),
    videoId: id(i),
    title: `${ARTISTAS[i % 4]} - Canción ${i + 1}`,
    channel: ARTISTAS[i % 4],
    artist: ARTISTAS[i % 4],
    track: `Canción ${i + 1}`,
    thumbnail: `https://i.ytimg.com/vi/${id(i)}/mqdefault.jpg`,
    duration: 180 + i * 7,
    // Relativa a hoy: con una fecha fija, «Añadidas recientemente» se vaciaba al
    // pasar un mes y la captura de Listas fallaba sin que nada hubiera cambiado
    addedAt: new Date(Date.now() - (i + 1) * 3_600_000).toISOString(),
}));
// Listas largas (plan 19, T6): lo que queda lejos de la pantalla no se pinta, y
// eso solo se ve con más filas de las que caben. Solo para sus pruebas: las
// demás capturas siguen con los datos de siempre
const LARGAS = Array.from({ length: 60 }, (_, i) => ({
    src: `idb://${id(i)}`,
    videoId: id(i),
    title: `${ARTISTAS[i % 4]} - Canción ${i + 1}`,
    channel: ARTISTAS[i % 4],
    artist: ARTISTAS[i % 4],
    track: `Canción ${i + 1}`,
    thumbnail: `https://i.ytimg.com/vi/${id(i)}/mqdefault.jpg`,
    duration: 180 + i * 7,
    addedAt: new Date(Date.UTC(2026, 8, 1, 12, 0, 0) - i * 3_600_000).toISOString(),
}));
const FAVORITOS = LARGAS.slice(0, 40).map((c) => ({ id: c.videoId, title: c.title, channel: c.channel, thumbnail: c.thumbnail, addedAt: c.addedAt }));
const HISTORIAL = LARGAS.slice(0, 40).map((c) => ({ id: c.videoId, title: c.title, channel: c.channel, thumbnail: c.thumbnail, downloadedAt: c.addedAt }));

// Relativas a hoy, como `addedAt`: «actualizada hace 3 días» no cambia con el calendario
const hace = (dias) => new Date(Date.now() - dias * 86_400_000).toISOString();
const LISTAS = [
    { id: '1790000000001', name: 'Para correr', description: 'Rápidas y con ritmo', createdAt: hace(3), songs: CANCIONES.slice(0, 5) },
    { id: '1790000000002', name: 'Tranquilas', description: '', createdAt: hace(2), songs: CANCIONES.slice(4, 11) },
];

// Las recomendadas de una lista (plan 25) salen de /api/radio: fijas, para que
// las capturas las enseñen siempre igual. Una ya está en la biblioteca
// (Canción 9), para que se vea «En tu biblioteca»
const PARECIDOS = ['Lluvia Fina', 'Marea', 'Norte Claro', 'Ocaso', 'Piedra Azul', 'Quimera'];
const RECOMENDABLES = [
    ...Array.from({ length: 8 }, (_, i) => ({
        id: `parecido${String(i).padStart(3, '0')}`,
        title: `${PARECIDOS[i % PARECIDOS.length]} - Tema ${i + 1}`,
        channel: PARECIDOS[i % PARECIDOS.length],
        duration: 190 + i * 5,
        thumbnail: `https://i.ytimg.com/vi/parecido${String(i).padStart(3, '0')}/mqdefault.jpg`,
    })),
    { id: id(8), title: CANCIONES[8].title, channel: CANCIONES[8].channel, duration: CANCIONES[8].duration, thumbnail: CANCIONES[8].thumbnail },
];

/** Abre una lista y espera a sus recomendadas (fijas, de RECOMENDABLES), para que no salgan a medio cargar. */
async function abrirLista(page, nombre) {
    await page.locator('.playlist-card', { hasText: nombre }).click();
    await expect(page.locator('#plRecomendadas .rec-fila')).toHaveCount(5, { timeout: 10_000 });
}

/** La app con los datos fijos, en la vista de Inicio y con las fuentes cargadas. */
async function preparar(page, { largas = false } = {}) {
    const canciones = largas ? LARGAS : CANCIONES;
    const extra = largas ? { favorites: FAVORITOS, downloadHistory: HISTORIAL } : {};
    await page.route('https://i.ytimg.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: MINIATURA }));
    await page.route('**/api/radio?**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidatas: RECOMENDABLES }) }));
    await page.route('https://lrclib.net/**', (r) => r.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify([{ id: 1, trackName: 'Canción 1', artistName: 'Aurora Norte', duration: 180, syncedLyrics: LETRA, plainLyrics: '' }]),
    }));
    await page.goto('/');
    await page.evaluate(() => new Promise((ok) => {
        const q = indexedDB.deleteDatabase('YTMusicDB');
        q.onsuccess = q.onerror = q.onblocked = () => ok();
    }));
    await page.evaluate(() => localStorage.clear());
    await page.goto('/');
    await expect(page.locator('#libraryCount')).toContainText(/\d/, { timeout: 15_000 });
    await page.evaluate(async ({ canciones, listas, extra }) => {
        // 20 s de silencio en WAV: sonando de verdad cuando se pausa con el botón
        const n = 8000 * 20;
        const buf = new ArrayBuffer(44 + n * 2);
        const v = new DataView(buf);
        const txt = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
        txt(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE'); txt(12, 'fmt ');
        v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true);
        v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); txt(36, 'data'); v.setUint32(40, n * 2, true);
        const audio = new Blob([buf], { type: 'audio/wav' });
        await new Promise((ok, ko) => {
            const req = indexedDB.open('YTMusicDB');
            req.onsuccess = () => {
                const tx = req.result.transaction(['kv_store', 'audio_blobs'], 'readwrite');
                tx.objectStore('kv_store').put(canciones, 'ytdl_library');
                tx.objectStore('kv_store').put(listas, 'ytdl_playlists');
                for (const [clave, valor] of Object.entries(extra)) tx.objectStore('kv_store').put(valor, clave);
                canciones.filter((s) => s.src.startsWith('idb://')).forEach((s) => tx.objectStore('audio_blobs').put(audio, s.src.slice(6)));
                tx.oncomplete = ok; tx.onerror = () => ko(tx.error);
            };
        });
    }, { canciones, listas: LISTAS, extra });
    await page.reload();
    const locales = canciones.filter((c) => c.src.startsWith('idb://')).length;
    await expect(page.locator('#libraryCount')).toContainText(String(locales), { timeout: 15_000 });
    // «Tu música» (plan 29) se carga en reposo y pinta el recuento de la biblioteca:
    // sin esperarlo, la captura salía con él o sin él según lo que tardara
    await expect(page.locator('#libraryRecuento')).toBeAttached({ timeout: 20_000 });
    // Las fuentes se cargan aparte (ficheros propios desde la T10 del plan 19): sin
    // ellas los iconos salen como palabras («library_music») y la captura no sirve. Se espera a tenerlas
    // (check() da true también si la fuente ni está registrada: se exige cargada)
    await page.waitForFunction(() => ['Material Symbols Outlined', 'Inter', 'Plus Jakarta Sans'].every((familia) =>
        [...document.fonts].some((f) => f.family.replace(/"/g, '') === familia && f.status === 'loaded')), null, { timeout: 30_000 });
    await page.evaluate(() => document.fonts.ready);
    await quieta(page);
}

/** Que todo se asiente: muelles, imágenes y fuentes. */
async function quieta(page, ms = 900) {
    await page.waitForTimeout(ms);
    // Solo las imágenes a la vista: las diferidas de fuera de pantalla no cargan hasta acercarse
    await page.evaluate(() => Promise.all([...document.images].filter((i) => {
        if (i.complete) return false;
        const r = i.getBoundingClientRect();
        return r.bottom > 0 && r.top < innerHeight && r.width > 0;
    }).map((i) => Promise.race([
        new Promise((ok) => { i.addEventListener('load', ok, { once: true }); i.addEventListener('error', ok, { once: true }); }),
        new Promise((ok) => setTimeout(ok, 5000)),
    ]))));
}

async function ir(page, vista) {
    await page.locator(`.nav-btn[data-view="${vista}"]:visible`).first().click();
    await quieta(page);
}

/** Pone la primera canción, la pausa al principio y abre la pantalla completa. */
async function pantallaCompleta(page) {
    await ir(page, 'libraryView');
    await page.locator('#libraryList .library-item', { hasText: 'Canción 1' }).first().locator('.library-item-info').click();
    await expect(page.locator('#playerBar')).not.toHaveClass(/hidden/, { timeout: 10_000 });
    await page.locator('#playerInfo').click();
    await quieta(page, 1400);
    // En pausa (con el botón de la app, para que su estado lo sepa) y al
    // principio: la barra de progreso y los tiempos, siempre iguales
    const suena = () => page.evaluate(() => ['mainAudio', 'deckAudio'].some((i) => document.getElementById(i)?.paused === false));
    if (await suena()) await page.locator('#fullPlayerPlay').click();
    await expect.poll(suena).toBe(false);
    await page.evaluate(() => {
        for (const i of ['mainAudio', 'deckAudio']) {
            const a = document.getElementById(i);
            if (a) { a.currentTime = 0; a.dispatchEvent(new Event('timeupdate')); }
        }
    });
    await quieta(page, 600);
}

const CAPTURA = {
    animations: 'disabled',
    caret: 'hide',
    maxDiffPixelRatio: 0.002,
};
const captura = (page, nombre, opciones = {}) => expect(page).toHaveScreenshot(`${nombre}.png`, { ...CAPTURA, ...opciones });
// Las de listas largas, sin tolerancia: lo que se deja de pintar lejos de la
// pantalla (T6) tiene que salir exactamente igual al acercarse
const capturaExacta = (page, nombre, opciones = {}) => captura(page, nombre, { maxDiffPixelRatio: 0, maxDiffPixels: 0, ...opciones });

/** Lleva a la mitad el contenedor con scroll que tiene dentro `selector`. */
async function aMitad(page, selector) {
    await page.locator(selector).first().evaluate((el) => {
        let c = el;
        while (c && !(c.scrollHeight > c.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(c).overflowY))) c = c.parentElement;
        (c ?? document.scrollingElement).scrollTop = Math.round(((c ?? document.scrollingElement).scrollHeight - (c ?? document.scrollingElement).clientHeight) / 2);
    });
    await quieta(page);
}

/**
 * Antes de abrir una ventana, la página arriba del todo: lo que queda detrás de
 * la hoja dependía del scroll que dejaba el paso anterior, y la captura salía
 * a veces con el fondo 20 px más arriba (plan 23).
 */
async function arriba(page) {
    await page.evaluate(() => {
        window.scrollTo(0, 0);
        for (const el of document.querySelectorAll('.app-view, .main-content, main')) el.scrollTop = 0;
    });
    await quieta(page, 300);
}

/**
 * Las ventanas de las listas (plan 23): «Nueva playlist» con dos canciones
 * elegidas, «Añadir a playlist» y «Añadir canciones» desde una lista. En
 * móvil, tableta y escritorio.
 */
async function ventanasDeListas(page, tamano) {
    await preparar(page);
    await ir(page, 'playlistsView');
    await arriba(page);
    await page.locator('#createPlaylistBtn:visible').first().click();
    await quieta(page);
    await page.fill('#playlistNameInput', 'Domingo');
    for (const titulo of ['Canción 2', 'Canción 3']) {
        await page.locator('#playlistCreateSongsList .selector-fila', { has: page.locator('.selector-titulo', { hasText: new RegExp(`^${titulo}$`) }) }).click();
    }
    await page.locator('#playlistNameInput').blur();
    await page.locator('#playlistCreateSongsList').evaluate((el) => { el.closest('.ventana-cuerpo').scrollTop = 0; });
    await quieta(page);
    await captura(page, `${tamano}-nueva-lista`);
    await page.keyboard.press('Escape');
    await quieta(page);

    await ir(page, 'libraryView');
    await arriba(page);
    await page.locator('#libraryList .library-item', { hasText: 'Canción 1' }).first().locator('.lib-add-playlist-btn').click();
    await quieta(page);
    await captura(page, `${tamano}-anadir-a-lista`);
    await page.keyboard.press('Escape');
    await quieta(page);

    await ir(page, 'playlistsView');
    await abrirLista(page, 'Para correr');
    await quieta(page);
    await arriba(page);
    await page.locator('#plMoreBtn:visible').click();
    await quieta(page);
    await page.locator('#plActionAdd').click();
    await quieta(page);
    await captura(page, `${tamano}-anadir-canciones`);
}

/**
 * «Editar playlist» y la zona de Importar (plan 23, D5 y D6), en móvil,
 * tableta y escritorio.
 */
async function ventanasEditarImportar(page, tamano) {
    await preparar(page);
    await ir(page, 'playlistsView');
    await abrirLista(page, 'Para correr');
    await quieta(page);
    await arriba(page);
    await page.locator('#plMoreBtn:visible').click();
    await quieta(page);
    await page.locator('#plActionEdit').click();
    await quieta(page);
    await page.locator('#editPlaylistNameInput').blur();
    await captura(page, `${tamano}-editar-lista`);
    await page.keyboard.press('Escape');
    await quieta(page);

    await ir(page, 'playlistsView');
    await arriba(page);
    await page.locator('#importPlaylistBtn:visible').click();
    await expect(page.locator('#importSheet')).not.toHaveClass(/hidden/);
    await quieta(page);
    await captura(page, `${tamano}-importar`);
}

for (const [tamano, uso] of [
    ['movil', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ['escritorio', { viewport: { width: 1280, height: 800 } }],
]) {
    test.describe(`estética · ${tamano}`, () => {
        test.use(uso);

        test('inicio', async ({ page }) => {
            await preparar(page);
            // «Para descubrir» llega de la nube, en un rato de calma
            await expect(page.locator('.ini-fila')).toHaveCount(6, { timeout: 20_000 });
            await quieta(page);
            await captura(page, `${tamano}-inicio`);
        });

        test('biblioteca: canciones (con algunas en la nube) y artistas', async ({ page }) => {
            await preparar(page);
            await ir(page, 'libraryView');
            await captura(page, `${tamano}-biblioteca-canciones`);
            await page.locator('#libraryModo [data-modo="artistas"]').click();
            await quieta(page);
            await captura(page, `${tamano}-biblioteca-artistas`);
        });

        test('listas y el detalle de una lista', async ({ page }) => {
            await preparar(page);
            await ir(page, 'playlistsView');
            await captura(page, `${tamano}-listas`);
            await abrirLista(page, 'Para correr');
            await quieta(page);
            await captura(page, `${tamano}-lista-detalle`);
        });

        test('ventanas de las listas', async ({ page }) => {
            await ventanasDeListas(page, tamano);
        });

        test('editar una lista e importar', async ({ page }) => {
            await ventanasEditarImportar(page, tamano);
        });

        test('pantalla completa, con letra, cola y editar', async ({ page }) => {
            await preparar(page);
            await pantallaCompleta(page);
            // El visualizador se mueve con la música: en pausa, pero se enmascara por si acaso
            const vis = page.locator('#fullPlayerVisualizer');
            await captura(page, `${tamano}-pantalla-completa`, { mask: [vis] });

            await page.locator('#lyricsToggle').click();
            // La letra llega de la red cuando quiere: con ella ya pintada, se
            // coloca el audio en la segunda línea («la que suena») y se avisa,
            // para que siempre sea esa la activa y las demás, con su profundidad
            await expect(page.locator('#lyricsContent .lyrics-line')).toHaveCount(5);
            await page.evaluate(() => {
                const a = document.getElementById('mainAudio');
                a.currentTime = 6;
                a.dispatchEvent(new Event('timeupdate'));
            });
            await expect(page.locator('#lyricsContent .lyrics-line.active')).toHaveText('Segunda línea, la que suena');
            await quieta(page, 1400);
            await captura(page, `${tamano}-letra`, { mask: [vis] });
            await page.locator('#lyricsBackBtn').click();
            await quieta(page);

            await page.locator('#fullPlayerQueue').click();
            await quieta(page);
            await captura(page, `${tamano}-cola`);
            await page.keyboard.press('Escape');
            await quieta(page);

            await page.locator('#fullPlayerEdit').click();
            await quieta(page);
            await captura(page, `${tamano}-editar`);
        });

        test('ajustes: la lista y un panel', async ({ page }) => {
            await preparar(page);
            await page.locator('#mobileAjustesBtn:visible, #sidebarAjustesBtn:visible').first().click();
            await quieta(page);
            await captura(page, `${tamano}-ajustes`);
            await page.locator('#ajustesLista [data-ir="dj"]').click();
            await quieta(page);
            await captura(page, `${tamano}-ajustes-dj`);
        });

        test('añadir música', async ({ page }) => {
            await preparar(page);
            await ir(page, 'anadirView');
            await captura(page, `${tamano}-anadir`);
        });

        test('listas largas: favoritos, historial y cola, arriba y a media lista', async ({ page }) => {
            // Seis capturas y 60 canciones: en el escritorio rozaba los 45 s del límite
            test.slow();
            await preparar(page, { largas: true });
            await ir(page, 'anadirView');
            for (const [panel, lista] of [['favorites', '#favoritesList'], ['history', '#historyList']]) {
                // A lo ancho salen ya desplegados (plan 44)
                if (await page.locator(`#${panel}Content`).isHidden()) await page.locator(`#${panel}Toggle`).click();
                await quieta(page);
                await expect(page.locator(`${lista} .history-item`)).toHaveCount(40);
                await page.locator(lista).scrollIntoViewIfNeeded();
                await quieta(page);
                await capturaExacta(page, `${tamano}-largas-${panel}`);
                await aMitad(page, `${lista} .history-item`);
                await capturaExacta(page, `${tamano}-largas-${panel}-mitad`);
                await page.locator(`#${panel}Toggle`).click();
                await quieta(page);
            }
            await pantallaCompleta(page);
            await page.locator('#fullPlayerQueue').click();
            await quieta(page);
            await expect(page.locator('#pqQueueList .pq-item')).toHaveCount(59);
            await capturaExacta(page, `${tamano}-largas-cola`);
            await aMitad(page, '#pqQueueList .pq-item');
            await capturaExacta(page, `${tamano}-largas-cola-mitad`);
        });

        test('selección múltiple y deshacer (plan 24)', async ({ page }) => {
            // Reloj controlable: el aviso de deshacer se va solo a los 3 s
            await page.clock.install();
            await preparar(page);
            await ir(page, 'playlistsView');
            await abrirLista(page, 'Para correr');
            await quieta(page);
            await arriba(page);
            const filas = page.locator('#playlistDetailList .library-item');
            await filas.nth(0).click({ modifiers: ['ControlOrMeta'] });
            await filas.nth(2).click({ modifiers: ['Shift'] });
            await quieta(page);
            await captura(page, `${tamano}-seleccion`);

            await page.locator('.sel-barra [data-accion="quitar"]').click();
            await expect(page.locator('.deshacer')).toBeVisible();
            // Parado justo después: avanzar más haría saltar su temporizador
            await page.clock.pauseAt(await page.evaluate(() => Date.now() + 250));
            await quieta(page);
            // La barra del tiempo se vacía con una animación CSS: se enmascara
            await captura(page, `${tamano}-deshacer`, { mask: [page.locator('.deshacer-tiempo')] });
        });

        test('tus datos', async ({ page }) => {
            await preparar(page);
            await ir(page, 'libraryView');
            await page.locator('#libraryDataBtn').click();
            await quieta(page);
            // «Sincronizado hace…» cambia con la hora: se enmascara
            // El título lleva el año en curso (plan 23, T5): enmascarado, para
            // que la captura no deje de coincidir el 1 de enero
            await captura(page, `${tamano}-tus-datos`, { mask: [page.locator('#dataSyncStatus'), page.locator('#dataWrappedTitle')] });
        });
    });
}

// La tableta (plan 23): de 768 px para arriba las hojas son ventanas centradas.
// Solo lo que cambia con el tamaño; el resto ya lo cubren móvil y escritorio
test.describe('estética · tableta', () => {
    test.use({ viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true });

    test('ventanas de las listas', async ({ page }) => {
        await ventanasDeListas(page, 'tableta');
    });

    test('editar una lista e importar', async ({ page }) => {
        await ventanasEditarImportar(page, 'tableta');
    });
});

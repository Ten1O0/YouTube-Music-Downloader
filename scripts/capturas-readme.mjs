/**
 * Las capturas del README (plan 21, T10; rehechas en el plan 45).
 *
 *     node scripts/capturas-readme.mjs              # todas
 *     node scripts/capturas-readme.mjs movil anio   # solo esas escenas, y los montajes
 *     node scripts/capturas-readme.mjs --montar     # solo los montajes
 *
 * Compila la web en una carpeta aparte, la sirve con `vite preview` en su
 * propio puerto y la abre en Chromium, sin conexión con el servidor: una
 * biblioteca de ejemplo, con artistas inventados y portadas que se dibujan
 * aquí mismo (nada de portadas reales, que tienen derechos de autor).
 *
 * Primero hace las capturas sueltas (en node_modules/.cache) y después las
 * monta, con su marco y el fondo transparente, en docs/capturas/: así se ven
 * bien con el tema claro y con el oscuro de GitHub.
 */

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { ARTISTAS, CANCIONES, FUERA, LETRA, LISTAS, dibujarPortadas } from './capturas-readme/ejemplo.mjs';
import { MONTAJES, pagina } from './capturas-readme/montajes.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = path.join(RAIZ, 'docs', 'capturas');
const CACHE = path.join(RAIZ, 'node_modules', '.cache', 'capturas-readme');
const DIST = path.join(CACHE, 'dist');
// Las de la página de descarga, que Vite mete en la web
const WEB = path.join(RAIZ, 'frontend', 'src', 'pages', 'capturas');
const SUELTAS = path.join(CACHE, 'sueltas');
const PUERTO = 5094;
const BASE = `http://127.0.0.1:${PUERTO}`;

// La fecha se fija para que las capturas no cambien con el día en que se hacen:
// fuera de la temporada del resumen, y a finales de año para el resumen
const HOY = '2026-11-12T18:40:00';
const FIN_DE_ANIO = '2026-12-29T18:40:00';

const MOVIL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const ESCRITORIO = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const COCHE = { viewport: { width: 800, height: 480 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

function servidor() {
    const cwd = path.join(RAIZ, 'frontend');
    execFileSync('npx', ['vite', 'build', '--outDir', DIST, '--emptyOutDir'], { cwd, stdio: 'ignore' });
    return spawn(process.execPath, [path.join(RAIZ, 'node_modules/vite/bin/vite.js'), 'preview', '--outDir', DIST, '--port', String(PUERTO), '--strictPort', '--host', '127.0.0.1'], { cwd, stdio: 'ignore' });
}

async function esperarServidor() {
    for (let i = 0; i < 80; i++) {
        try { await fetch(BASE); return; } catch { await new Promise((r) => setTimeout(r, 250)); }
    }
    throw new Error('vite preview no arrancó');
}

/** La biblioteca, las listas, las favoritas y un año de escuchas, en IndexedDB. */
async function sembrar(page, portadas) {
    await page.evaluate(async ({ canciones, listas, portadas }) => {
        // Un pulso con ruido, de la duración de cada canción: el visualizador tiene qué enseñar
        const audioDe = (segundos) => {
            const n = 4000 * segundos;
            const v = new DataView(new ArrayBuffer(44 + n));
            const txt = (o, s) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
            txt(0, 'RIFF'); v.setUint32(4, 36 + n, true); txt(8, 'WAVE'); txt(12, 'fmt ');
            v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 4000, true);
            v.setUint32(28, 4000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); txt(36, 'data'); v.setUint32(40, n, true);
            const bytes = new Uint8Array(v.buffer, 44);
            for (let i = 0; i < n; i++) {
                const golpe = Math.exp(-(i % 2000) / 700);
                bytes[i] = 128 + golpe * 40 * Math.sin(i * 0.11) + 16 * Math.sin(i * 0.52) + 12 * Math.sin(i * 1.13) + (Math.random() - 0.5) * 34;
            }
            return new Blob([v.buffer], { type: 'audio/wav' });
        };
        const todas = canciones.map((c, i) => ({
            src: c.nube ? `nube://${c.id}` : `idb://${c.id}`, ...(c.nube ? { nube: true } : {}),
            videoId: c.id, title: `${c.artista} - ${c.titulo}`, channel: c.artista, artist: c.artista, track: c.titulo,
            thumbnail: portadas[c.id], duration: c.duracion, loudness: { lufs: -14 },
            addedAt: new Date(Date.now() - i * 7 * 3_600_000).toISOString(),
        }));
        const db = await new Promise((ok) => { const r = indexedDB.open('YTMusicDB'); r.onsuccess = () => ok(r.result); });
        const tx = db.transaction(['kv_store', 'audio_blobs', 'escuchas'], 'readwrite');
        const kv = tx.objectStore('kv_store');
        kv.put(todas, 'ytdl_library');
        kv.put(listas.map((l, k) => ({
            id: `17900000000${10 + k}`, name: l.nombre, description: l.descripcion ?? '',
            createdAt: new Date(Date.now() - k * 86_400_000).toISOString(), songs: l.canciones.map((i) => todas[i]),
        })), 'ytdl_playlists');
        kv.put([0, 4, 7, 9, 14, 17, 20, 26].map((i) => ({ id: todas[i].videoId, title: todas[i].title, channel: todas[i].channel, thumbnail: todas[i].thumbnail })), 'favorites');
        todas.filter((s) => !s.nube).forEach((s) => tx.objectStore('audio_blobs').put(audioDe(s.duration), s.videoId));

        // Un año de escuchas: por temporadas, cada una con su artista
        let x = 11;
        const azar = () => (x = (x * 16807) % 2147483647) / 2147483647;
        const enero = new Date(new Date().getFullYear(), 0, 1);
        const dias = Math.floor((Date.now() - enero) / 86_400_000);
        const cuentas = {};
        for (let d = 0; d <= dias; d++) {
            if (azar() < 0.1) continue;
            const temporada = Math.floor(d / 19) * 5 % 12;
            const cuantas = 2 + Math.floor(azar() * 9);
            for (let i = 0; i < cuantas; i++) {
                const artista = azar() < 0.45 ? temporada : azar() < 0.12 ? 0 : Math.floor(azar() * 12);
                const s = todas[artista + 12 * Math.floor(azar() * azar() * 3)];
                const t = new Date(enero.getFullYear(), 0, 1 + d, [8, 14, 18, 22, 23][Math.floor(azar() * 5)], i * 4).getTime();
                if (t > Date.now()) continue;
                tx.objectStore('escuchas').put({ clave: s.videoId, videoId: s.videoId, artista: s.artist, cancion: s.track, t, segundos: s.duration });
                cuentas[s.videoId] = { n: (cuentas[s.videoId]?.n ?? 0) + 1, ultima: new Date(t).toISOString() };
            }
        }
        kv.put(cuentas, 'ytdl_escuchas');
        kv.put(true, `resumen_avisado_${enero.getFullYear()}`);
        localStorage.setItem('nube_tuya_vista', '1');
        await new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); });
        db.close();
    }, { canciones: CANCIONES, listas: LISTAS, portadas });
}

const quieta = async (page, ms = 900) => {
    await page.waitForTimeout(ms);
    await page.evaluate(() => document.fonts.ready);
};

const deYoutube = (c) => ({ id: c.id, url: `https://www.youtube.com/watch?v=${c.id}`, title: `${c.artista} - ${c.titulo}`, channel: c.artista, duration: c.duracion, thumbnail: `https://i.ytimg.com/vi/${c.id}/mqdefault.jpg` });

/** Una página con la app sembrada y un servidor de mentira detrás. */
async function abrir(browser, portadas, opciones, hoy = HOY) {
    const contexto = await browser.newContext({ locale: 'en-US', ...opciones, serviceWorkers: 'block' });
    const page = await contexto.newPage();
    page.on('pageerror', (e) => console.warn('   ! error en la página:', e.message));
    await page.addInitScript((hoy) => {
        const Real = Date;
        const salto = new Real(hoy).getTime() - Real.now();
        globalThis.Date = class extends Real {
            constructor(...a) { if (a.length) super(...a); else super(Real.now() + salto); }
            static now() { return Real.now() + salto; }
        };
    }, hoy);
    const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await page.route(/i\.ytimg\.com\/vi\//, (r) => {
        const portada = portadas[/\/vi\/([^/]+)\//.exec(r.request().url())[1]];
        return portada ? r.fulfill({ contentType: 'image/jpeg', body: Buffer.from(portada.split(',')[1], 'base64') }) : r.abort();
    });
    await page.route('https://lrclib.net/**', (r) => json(r, [{ id: 1, trackName: CANCIONES[0].titulo, artistName: CANCIONES[0].artista, duration: CANCIONES[0].duracion, syncedLyrics: LETRA, plainLyrics: '' }]));
    await page.route(/^http:\/\/127\.0\.0\.1:\d+\/api\//, (r) => {
        const url = new URL(r.request().url());
        if (url.pathname.endsWith('/api/radio')) return json(r, { candidatas: FUERA.map(deYoutube) });
        if (url.pathname.endsWith('/api/search')) return json(r, { results: FUERA.slice(0, 5).map(deYoutube) });
        if (url.pathname.endsWith('/api/listas-para-ti')) {
            const artista = url.searchParams.get('artista');
            const k = ARTISTAS.findIndex((a) => a.nombre === artista);
            return json(r, { listas: ['Essentials', 'Deep cuts', 'Late night'].map((n, i) => ({ id: `PLejemplo${k}x${i}`, title: `${artista}: ${n}`, channel: 'Music', portada: FUERA[(k * 3 + i) % FUERA.length].id })) });
        }
        if (url.pathname.endsWith('/api/import/match')) return json(r, { id: 'a'.repeat(32), total: 7 });
        if (url.pathname.includes('/api/import/match/')) {
            return json(r, { estado: 'hecho', hechas: 7, total: 7, canciones: FUERA.slice(0, 7).map((c, i) => ({
                origen: { titulo: c.titulo, artista: c.artista, duracionMs: c.duracion * 1000 },
                candidatas: [{ ...deYoutube(c), ...(i === 2 ? { title: `${c.titulo} (live session)`, channel: 'Somebody', duration: c.duracion + 95 } : {}) }],
            })) });
        }
        return json(r, {}, 503);
    });
    await page.goto(BASE);
    await page.waitForFunction(() => /\d/.test(document.getElementById('libraryCount')?.textContent ?? ''), null, { timeout: 30_000 });
    await sembrar(page, portadas);
    await page.reload();
    await page.waitForFunction(() => /[1-9]/.test(document.getElementById('libraryCount')?.textContent ?? ''), null, { timeout: 15_000 }).catch(async () => {
        throw new Error(`La biblioteca no se ha sembrado: «${await page.locator('#libraryCount').textContent()}»`);
    });
    await page.locator('.ini-cartel').first().waitFor({ timeout: 15_000 }).catch(() => console.warn('   ! sin playlists sugeridas'));
    await quieta(page, 1500);
    const foto = async (nombre) => {
        await quieta(page, 500);
        await page.screenshot({ path: path.join(SUELTAS, `${nombre}.png`), animations: 'disabled' });
        console.log('  ', nombre);
    };
    return { page, foto, cerrar: () => contexto.close() };
}

async function ir(page, vista) {
    await page.locator(`.nav-btn[data-view="${vista}"]:visible`).first().click();
    await quieta(page);
}

async function abrirLista(page, nombre) {
    await ir(page, 'playlistsView');
    await page.locator('.playlist-card', { hasText: nombre }).first().click();
    await quieta(page, 1500);
}

/** Lleva la canción a un segundo y la deja en pausa, sin que el botón cambie. */
async function enElSegundo(page, segundo) {
    await page.evaluate((s) => {
        const a = document.getElementById('mainAudio');
        a.currentTime = s;
        a.dispatchEvent(new Event('timeupdate'));
    }, segundo);
    await quieta(page, 700);
}

/** La primera canción de «Night drive», sonando. */
async function sonando(page) {
    await abrirLista(page, 'Night drive');
    await page.locator('#playlistDetailList .library-item .library-item-info').first().click();
    await quieta(page, 1800);
}

const arriba = (page) => page.evaluate(() => document.querySelector('.main-content').scrollTo(0, 0));

const ESCENAS = {
    async movil(browser, portadas) {
        const { page, foto, cerrar } = await abrir(browser, portadas, MOVIL);
        await foto('movil-inicio');
        await ir(page, 'libraryView');
        await foto('movil-biblioteca');
        await ir(page, 'playlistsView');
        await foto('movil-listas');
        await abrirLista(page, 'Sunday slow');
        await page.evaluate(() => {
            const caja = document.querySelector('.main-content');
            caja.scrollTop += document.querySelector('#playlistDetailList').getBoundingClientRect().top - 90;
        });
        await foto('movil-lista');
        await ir(page, 'anadirView');
        await page.fill('#youtubeUrl', 'late night indie');
        await page.keyboard.press('Enter');
        await page.evaluate(() => document.activeElement?.blur());   // con el teclado abierto no hay barra de abajo
        await quieta(page, 1500);
        await foto('movil-buscar');
        await sonando(page);
        await page.locator('#playerInfo').click();
        await quieta(page, 1500);
        await enElSegundo(page, 74);
        await foto('movil-reproductor');
        await page.locator('#lyricsToggle').click();
        await quieta(page, 1500);
        await foto('movil-letra');
        await page.locator('#lyricsBackBtn').click();
        await quieta(page);
        await page.locator('#fullPlayerQueue').click();
        await foto('movil-cola');
        await cerrar();
    },
    async dj(browser, portadas) {
        for (const [quien, opciones] of [['movil', MOVIL], ['pc', ESCRITORIO]]) {
            const { page, foto, cerrar } = await abrir(browser, portadas, opciones);
            await page.locator('.ini-dj-abrir').click();
            await quieta(page, 1200);
            await foto(`${quien}-dj-pagina`);
            await page.locator('#djView .djp-artista').first().click();
            await quieta(page, 3500);
            await foto(`${quien}-dj`);
            await cerrar();
        }
    },
    async importar(browser, portadas) {
        const { page, foto, cerrar } = await abrir(browser, portadas, MOVIL);
        await ir(page, 'playlistsView');
        await page.locator('#importPlaylistBtn').click();
        await quieta(page);
        const filas = FUERA.slice(0, 7).map((c, i) => `"spotify:track:${i}","${c.titulo}","${c.artista}","Album","${c.duracion * 1000}",""`);
        await page.setInputFiles('#importFile', { name: 'Autumn_walks.csv', mimeType: 'text/csv', buffer: Buffer.from(['"Track URI","Track Name","Artist Name(s)","Album Name","Duration (ms)","ISRC"', ...filas].join('\n')) });
        await page.locator('#importSearchBtn').click();
        await page.locator('#importReviewList .import-row').first().waitFor({ timeout: 20_000 });
        await foto('movil-importar');
        await cerrar();
    },
    async anio(browser, portadas) {
        const { page, foto, cerrar } = await abrir(browser, portadas, MOVIL, FIN_DE_ANIO);
        await page.locator('#anioBanda').click();
        const vista = page.locator('#wrappedView');
        await vista.waitFor({ state: 'visible' });
        await quieta(page, 2500);
        await foto('anio-abre');
        const boton = await page.locator('.anio-graba').boundingBox();
        await page.mouse.move(boton.x + boton.width / 2, boton.y + boton.height / 2);
        await page.mouse.down();
        await page.waitForFunction(() => document.getElementById('wrappedView').dataset.pantalla !== 'abre', null, { timeout: 15_000 });
        await page.mouse.up();
        const vistas = new Set();
        for (let i = 0; i < 16; i++) {
            const pantalla = await vista.getAttribute('data-pantalla');
            if (pantalla === 'cancion' && await page.locator('.anio-opcion').count()) await page.locator('.anio-opcion[data-puesto="0"]').click();
            await page.evaluate(() => document.activeElement?.blur());
            await quieta(page, 3200);
            if (!vistas.has(pantalla)) await foto(`anio-${pantalla}`);
            vistas.add(pantalla);
            if (pantalla === 'final') break;
            await page.locator('#anioSiguiente').focus();
            await page.keyboard.press('ArrowRight');
            await quieta(page, 300);
        }
        await cerrar();
    },
    async coche(browser, portadas) {
        const { page, foto, cerrar } = await abrir(browser, portadas, COCHE);
        await foto('coche-inicio');
        await sonando(page);
        await page.locator('#playerInfo').click();
        await quieta(page, 1500);
        await enElSegundo(page, 74);
        await foto('coche-reproductor');
        await cerrar();
    },
    /** Las dos de /download, en castellano: es el idioma por defecto de la página. */
    async web(browser, portadas) {
        const { page, foto, cerrar } = await abrir(browser, portadas, { ...MOVIL, locale: 'es-ES' });
        await foto('web-inicio');
        await sonando(page);
        await page.locator('#playerInfo').click();
        await quieta(page, 1500);
        await enElSegundo(page, 74);
        await foto('web-reproductor');
        await cerrar();
    },
    async escritorio(browser, portadas) {
        const { page, foto, cerrar } = await abrir(browser, portadas, ESCRITORIO);
        await sonando(page);
        await page.locator('#plRecomendadas .rec-fila').first().waitFor({ timeout: 15_000 });
        await enElSegundo(page, 74);
        await quieta(page, 2500);
        await arriba(page);
        await foto('pc-lista');
        await ir(page, 'homeView');
        await foto('pc-inicio');
        await ir(page, 'libraryView');
        await foto('pc-biblioteca');
        await cerrar();
    },
};

/** Un PNG, a WebP y al ancho que se pida. */
async function guardarWebp(page, png, destino, ancho = 0) {
    const webp = await page.evaluate(async ({ datos, ancho }) => {
        const imagen = new Image();
        imagen.src = `data:image/png;base64,${datos}`;
        await imagen.decode();
        const e = ancho ? ancho / imagen.width : 1;
        const c = Object.assign(document.createElement('canvas'), { width: Math.round(imagen.width * e), height: Math.round(imagen.height * e) });
        c.getContext('2d').drawImage(imagen, 0, 0, c.width, c.height);
        return c.toDataURL('image/webp', 0.86).split(',')[1];
    }, { datos: png.toString('base64'), ancho });
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, Buffer.from(webp, 'base64'));
    console.log(`   ${path.basename(destino)}`, `${Math.round(fs.statSync(destino).size / 1024)} kB`);
}

/** Cada montaje, de HTML a WebP con el fondo transparente; y las de la web, sueltas. */
async function montar(browser) {
    const page = await browser.newPage({ viewport: { width: 1760, height: 1200 } });
    for (const [nombre, montaje] of Object.entries(MONTAJES)) {
        const leer = (n) => `data:image/png;base64,${fs.readFileSync(path.join(SUELTAS, `${n}.png`)).toString('base64')}`;
        await page.setContent(pagina(montaje, leer));
        await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
        const png = await page.locator('#montaje').screenshot({ omitBackground: true });
        await guardarWebp(page, png, path.join(SALIDA, `${nombre}.webp`));
    }
    for (const nombre of ['inicio', 'reproductor']) {
        await guardarWebp(page, fs.readFileSync(path.join(SUELTAS, `web-${nombre}.png`)), path.join(WEB, `${nombre}.webp`), 585);
    }
}

const pedidas = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const soloMontar = process.argv.includes('--montar');
const proc = soloMontar ? null : servidor();
const browser = await chromium.launch();
try {
    if (!soloMontar) {
        await esperarServidor();
        fs.mkdirSync(SUELTAS, { recursive: true });
        const lienzo = await browser.newPage();
        const portadas = await lienzo.evaluate(dibujarPortadas, { artistas: ARTISTAS, canciones: [...CANCIONES, ...FUERA] });
        await lienzo.close();
        // De tres en tres: todas a la vez cargan demasiado el ordenador
        const cola = pedidas.length ? pedidas : Object.keys(ESCENAS);
        await Promise.all([1, 2, 3].map(async () => {
            for (let nombre = cola.shift(); nombre; nombre = cola.shift()) await ESCENAS[nombre](browser, portadas);
        }));
    }
    await montar(browser);
} finally {
    await browser.close();
    proc?.kill();
}

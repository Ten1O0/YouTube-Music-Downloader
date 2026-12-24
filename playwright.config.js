/**
 * Configuración de los recorridos críticos (plan 06, T7).
 *
 * Levanta el backend real con `yt_dlp` simulado (test/e2e/fake_ytdlp) para que
 * las descargas sean instantáneas, deterministas y sin red.
 *
 * Estos recorridos no saben nada de cómo está organizado el código por dentro,
 * así que siguen valiendo después de la modularización del plan 08: son la
 * definición ejecutable de "la aplicación hace lo mismo que antes".
 */

import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

// Varias partes a la vez (`--shard`), cada una con su servidor y sus datos:
//     E2E_PUERTO=5101 E2E_SIN_COMPILAR=1 npx playwright test --shard=1/4
// La web se compila antes, una sola vez (`npm run build`).
const PUERTO = Number(process.env.E2E_PUERTO ?? 5099);
const PARTE = process.env.E2E_PUERTO ? `-${PUERTO}` : '';
const DATOS = path.resolve(`test/e2e/.tmp-data${PARTE}`);
process.env.E2E_DATOS = DATOS; // sesion.js crea ahí los usuarios de prueba
const BASE = `http://127.0.0.1:${PUERTO}`;
const FAKE_YTDLP = path.resolve('test/e2e/fake_ytdlp');

export default defineConfig({
    testDir: './test/e2e',
    testMatch: '**/*.spec.js',

    // Las descargas escriben en disco y el servidor guarda estado en memoria:
    // en serie es más lento pero evita cruces entre recorridos.
    // (con varias partes, el reparto es por recorrido y no por fichero)
    fullyParallel: Boolean(PARTE),
    outputDir: `test-results${PARTE}`,
    workers: 1,

    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    timeout: 45_000,
    expect: { timeout: 10_000 },

    reporter: process.env.CI ? [['html'], ['list']] : 'list',

    use: {
        baseURL: BASE,
        // El locale por defecto de Playwright es en-US, y desde el plan 05 la
        // aplicación detecta el idioma del navegador: sin esto arrancaría en
        // inglés y los recorridos compararían contra el idioma equivocado.
        locale: 'es-ES',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
    },

    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ],

    webServer: {
        // El servidor sirve también el frontend, así que no hace falta Vite.
        // Siempre contra un bundle recién hecho: sin dist/ no hay web, y un
        // dist/ viejo haría pasar los recorridos con código antiguo.
        command: `${process.env.E2E_SIN_COMPILAR ? '' : 'npm run build && '}${PARTE ? `mkdir -p ${DATOS}/tmp && ` : ''}python3 backend/server.py`,
        url: `${BASE}/api/health`,
        reuseExistingServer: !process.env.CI,
        // El build más el arranque de Flask rozaban los 30 s en este Mac
        timeout: 90_000,
        env: {
            // Anteponer el yt_dlp simulado: server.py invoca `-m yt_dlp`
            PYTHONPATH: FAKE_YTDLP,
            JWT_SECRET: 'secreto-solo-para-e2e',
            YTDL_DATA_DIR: DATOS,
            ...(PARTE ? { TMPDIR: `${DATOS}/tmp` } : {}),
            PORT: String(PUERTO),
            FLASK_RUN_PORT: String(PUERTO),
            // Los 17 recorridos descargan más de 10 canciones por minuto: con
            // el límite de /api/download, los últimos fallaban (plan 09, T23)
            YTDL_DISABLE_RATELIMIT: '1',
        },
    },
});

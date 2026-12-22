/**
 * Inicio de sesión en la APK. Se hace en el navegador y Google devuelve a la app
 * con un enlace (ytdlauth://auth?codigo=…).
 *
 * Ese enlace lo puede fabricar cualquier web, así que por sí solo no vale: la app
 * guarda un secreto antes de abrir el navegador, y el código solo se cambia por la
 * sesión presentando ese secreto. Un enlace que la app no ha pedido se ignora.
 */

import { SERVIDOR } from '../config/env.js';
import { i18n } from '../i18n/language-manager.js';
import { showStatus } from '../ui/status.js';

// En localStorage y no en memoria: Android puede cerrar la app mientras se está en el navegador
const PENDIENTE_KEY = 'auth_pendiente';
const PENDIENTE_VIDA = 15 * 60 * 1000;

const base64url = (bytes) => btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

/** Prepara un inicio de sesión y devuelve la dirección que hay que abrir en el navegador. */
export async function direccionInicioSesion() {
    const secreto = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const huella = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secreto));
    localStorage.setItem(PENDIENTE_KEY, JSON.stringify({ secreto, creado: Date.now() }));
    return `${SERVIDOR}/auth/native?reto=${base64url(new Uint8Array(huella))}`;
}

/** Saca el secreto pendiente. Sirve una vez: se borra al leerlo. */
function recogerPendiente() {
    const guardado = localStorage.getItem(PENDIENTE_KEY);
    localStorage.removeItem(PENDIENTE_KEY);
    try {
        const { secreto, creado } = JSON.parse(guardado);
        return Date.now() - creado < PENDIENTE_VIDA ? secreto : null;
    } catch {
        return null;
    }
}

/** Atiende un enlace que ha abierto la app. Devuelve si ha iniciado la sesión. */
export async function atenderEnlace(enlace) {
    const codigo = /^ytdlauth:\/\/auth\/?\?codigo=([\w-]+)$/.exec(enlace)?.[1];
    if (!codigo) return false;
    const secreto = recogerPendiente();
    if (!secreto) return false;

    try {
        const res = await fetch(`${SERVIDOR}/api/auth/native/canjear`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ codigo, secreto })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { token, user } = await res.json();
        localStorage.setItem('auth_token', token);
        localStorage.setItem('auth_user', JSON.stringify(user));
    } catch (e) {
        console.error('[NativeAuth] No se pudo canjear el código:', e);
        showStatus(i18n.t('auth_link_error'), 'error');
        return false;
    }

    showStatus(i18n.t('auth_linked'), 'success');
    // Delay reload to let the user see the success message
    setTimeout(() => globalThis.location.reload(), 1200);
    return true;
}

export function initDeepLinks() {
    try {
        const { App } = globalThis.Capacitor?.Plugins ?? {};
        if (!App) return;

        // 1. Listen for background -> foreground transitions
        App.addListener('appUrlOpen', (event) => atenderEnlace(event.url));

        // 2. Handle Cold Start (App was closed when link was clicked)
        setTimeout(async () => {
            const ret = await App.getLaunchUrl();
            if (ret?.url) await atenderEnlace(ret.url);
        }, 1500); // Wait for app to be ready
    } catch (e) {
        console.warn('[DeepLink] Capacitor not available, skipping deep link setup:', e);
    }
}

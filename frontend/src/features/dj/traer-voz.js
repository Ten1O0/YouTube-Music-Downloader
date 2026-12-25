import { apiBase, isNative } from '../../config/env.js';

/**
 * El MP3 de una frase, o null. En la app no vale `fetch`: los POST los hace
 * Capacitor por su cuenta y lee la respuesta como texto, que estropea el audio.
 * Se le pide a él, diciéndole que son datos: los da en base64.
 */
export async function traerVoz(texto) {
    const url = `${apiBase()}/api/dj/voz`;
    const headers = { 'Content-Type': 'application/json' };
    const nativo = isNative() && globalThis.Capacitor?.Plugins?.CapacitorHttp;
    if (!nativo) {
        const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ texto }) });
        return res.ok ? res.blob() : null;
    }
    const { status, data } = await nativo.request({ url, method: 'POST', headers, data: { texto }, responseType: 'blob' });
    return status === 200 ? new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'audio/mpeg' }) : null;
}

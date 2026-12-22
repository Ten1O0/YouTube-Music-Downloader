/**
 * Inicio de sesión en la APK: solo vale el enlace de vuelta que la app ha pedido.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { loadApp } from './harness.mjs';

const VUELTA = 'ytdlauth://auth?codigo=Cod-igo_1';

function app({ ok = true } = {}) {
    const mundo = loadApp({ isNative: true });
    mundo.context.crypto = webcrypto;
    mundo.context.Uint8Array = Uint8Array;
    mundo.context.setTimeout = () => 0;   // sin recargar la página
    mundo.peticiones = [];
    mundo.context.fetch = async (url, opciones) => {
        mundo.peticiones.push({ url, ...JSON.parse(opciones.body) });
        return { ok, status: ok ? 200 : 401, json: async () => ({ token: 'sesion', user: { id: 7, name: 'Ana' } }) };
    };
    return mundo;
}

const sesion = (m) => m.localStorage.getItem('auth_token');

describe('inicio de sesión en la APK', () => {
    test('abre el navegador con la huella del secreto, no con el secreto', async () => {
        const m = app();
        const url = new URL(await m.api.direccionInicioSesion());
        const { secreto } = JSON.parse(m.localStorage.getItem('auth_pendiente'));
        assert.equal(url.origin + url.pathname, 'https://music.dannarita.com/auth/native');
        assert.match(secreto, /^[\w-]{43}$/);
        assert.equal(url.searchParams.get('reto'), createHash('sha256').update(secreto).digest('base64url'));
        assert.ok(!url.href.includes(secreto));
    });

    test('cada intento usa un secreto distinto', async () => {
        const m = app();
        assert.notEqual(await m.api.direccionInicioSesion(), await m.api.direccionInicioSesion());
    });

    test('el enlace pedido inicia la sesión, una sola vez', async () => {
        const m = app();
        await m.api.direccionInicioSesion();
        const { secreto } = JSON.parse(m.localStorage.getItem('auth_pendiente'));
        // Android entrega el mismo enlace por appUrlOpen y por getLaunchUrl
        const [una, otra] = await Promise.all([m.api.atenderEnlace(VUELTA), m.api.atenderEnlace(VUELTA)]);
        assert.deepEqual([una, otra], [true, false]);
        assert.deepEqual(m.peticiones, [{
            url: 'https://music.dannarita.com/api/auth/native/canjear', codigo: 'Cod-igo_1', secreto,
        }]);
        assert.equal(sesion(m), 'sesion');
        assert.deepEqual(JSON.parse(m.localStorage.getItem('auth_user')), { id: 7, name: 'Ana' });
        assert.equal(m.localStorage.getItem('auth_pendiente'), null);
    });

    test('un enlace que la app no ha pedido se ignora', async () => {
        const m = app();
        assert.equal(await m.api.atenderEnlace(VUELTA), false);
        assert.equal(sesion(m), null);
        assert.equal(m.peticiones.length, 0);
    });

    test('un enlace con la sesión dentro (el formato antiguo) ya no entra', async () => {
        const m = app();
        await m.api.direccionInicioSesion();
        const user = encodeURIComponent(JSON.stringify({ id: 1, name: 'Otra persona' }));
        for (const enlace of [
            `ytdlauth://auth?token=ajena&user=${user}`,
            `es.dannarita.music://auth?token=ajena&user=${user}`,
            `https://ejemplo.com/?token=ajena&user=${user}`,
            `ytdlauth://auth?codigo=a&token=ajena&user=${user}`,
            'ytdlauth://otro?codigo=a', 'https://ejemplo.com/?codigo=a', '',
        ]) assert.equal(await m.api.atenderEnlace(enlace), false, enlace);
        assert.equal(sesion(m), null);
        assert.equal(m.peticiones.length, 0);
        assert.ok(m.localStorage.getItem('auth_pendiente'), 'el intento bueno sigue en pie');
    });

    test('pasados 15 minutos hay que empezar de nuevo', async () => {
        const m = app();
        m.localStorage.setItem('auth_pendiente', JSON.stringify({ secreto: 'x', creado: Date.now() - 16 * 60_000 }));
        assert.equal(await m.api.atenderEnlace(VUELTA), false);
        assert.equal(m.peticiones.length, 0);
    });

    test('si el servidor rechaza el código no queda sesión', async () => {
        const m = app({ ok: false });
        await m.api.direccionInicioSesion();
        assert.equal(await m.api.atenderEnlace(VUELTA), false);
        assert.equal(sesion(m), null);
    });
});

/**
 * El MP3 del DJ llega entero. En la APK los POST los hace Capacitor, que lee
 * la respuesta como texto si no se le dice otra cosa: en la 2.7.0 el audio
 * llegaba estropeado y el DJ no hablaba.
 */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { traerVoz } from '../../frontend/src/features/dj/traer-voz.js';

const MP3 = Uint8Array.from([0xff, 0xfb, 0x90, 0x00, 0x80, 0xc3, 0x28, 0x0a]);
const bytes = async (blob) => [...new Uint8Array(await blob.arrayBuffer())];
const fetchReal = globalThis.fetch;

globalThis.location ??= { protocol: 'https:' };
globalThis.navigator ??= { userAgent: '' };
afterEach(() => { delete globalThis.Capacitor; globalThis.fetch = fetchReal; });

const enApk = (respuesta) => {
    const pedidas = [];
    globalThis.Capacitor = { isNative: true, Plugins: { CapacitorHttp: { request: async (o) => { pedidas.push(o); return respuesta; } } } };
    globalThis.fetch = () => { throw new Error('en la APK no se usa fetch'); };
    return pedidas;
};

describe('La voz del DJ', () => {
    test('en la APK se pide como datos y llega byte a byte', async () => {
        const pedidas = enApk({ status: 200, data: Buffer.from(MP3).toString('base64') });
        const mp3 = await traerVoz('Hola');
        assert.equal(pedidas[0].responseType, 'blob');
        assert.deepEqual(pedidas[0].data, { texto: 'Hola' });
        assert.match(pedidas[0].url, /^https:.*\/api\/dj\/voz$/);
        assert.equal(mp3.type, 'audio/mpeg');
        assert.deepEqual(await bytes(mp3), [...MP3]);
    });

    test('en la web va por fetch', async () => {
        globalThis.fetch = async (url, o) => { assert.equal(url, '/api/dj/voz'); assert.equal(JSON.parse(o.body).texto, 'Hola'); return new Response(MP3); };
        assert.deepEqual(await bytes(await traerVoz('Hola')), [...MP3]);
    });

    test('sin voz, null: el DJ solo escribe', async () => {
        enApk({ status: 503, data: '' });
        assert.equal(await traerVoz('Hola'), null);
        delete globalThis.Capacitor;
        globalThis.fetch = async () => new Response('', { status: 503 });
        assert.equal(await traerVoz('Hola'), null);
    });
});

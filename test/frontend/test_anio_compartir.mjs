/**
 * Lo que se comparte de «Tu año en un disco» (plan 35): qué lleva la lámina y
 * por dónde sale en cada sitio. Con un contexto de mentira que apunta lo escrito.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './harness.mjs';

function lienzoFalso(anchoPorLetra = 18) {
    const textos = [];
    const imagenes = [];
    const ctx = new Proxy({ font: '' }, {
        get: (o, k) => {
            if (k in o) return o[k];
            if (k === 'measureText') return (t) => ({ width: String(t).length * anchoPorLetra });
            if (k === 'fillText') return (t) => textos.push(t);
            if (k === 'drawImage') return (...a) => imagenes.push(a);
            return () => {};
        },
        set: (o, k, v) => { o[k] = v; return true; },
    });
    return { ctx, textos, imagenes };
}

const { api } = loadApp();
const h = {
    t: (clave, v) => (v ? `${clave}:${Object.values(v).join(',')}` : clave),
    rato: () => ['2 horas'], unir: (p) => p[0],
};
const escuchas = Array.from({ length: 30 }, (_, i) => ({ videoId: 'aaaaaaaaaaa', artista: 'Rosalia', cancion: '<b>Malamente</b>', t: Date.UTC(2026, 1, 1 + i, 12), segundos: 200 }));
const surcos = api.leerSurcos(escuchas, { anio: 2026, zonaHoraria: 'UTC', ahora: Date.UTC(2027, 0, 2) });

describe('la lámina', () => {
    test('lleva el titular, la canción tal cual y de dónde sale; y ninguna carátula', () => {
        const { ctx, textos, imagenes } = lienzoFalso();
        api.dibujarLamina(ctx, { surcos, h, tono: ['#fff', '#000'], animal: 'perro' });
        const dicho = textos.join(' · ');
        assert.match(dicho, /Rosalia/);
        assert.ok(textos.includes('<b>Malamente</b>'), 'fillText no interpreta nada: va tal cual');
        assert.ok(textos.includes('music.dannarita.com'));
        assert.equal(imagenes.length, 0, 'una carátula de fuera impediría exportar el lienzo');
    });

    test('un título larguísimo se recorta con puntos suspensivos y cabe', () => {
        const { ctx } = lienzoFalso(20);
        const corto = api.recortar(ctx, 'x'.repeat(200), 400);
        assert.ok(corto.endsWith('…') && corto.length * 20 <= 400);
        assert.equal(api.recortar(ctx, 'Hola', 400), 'Hola');
    });
});

describe('por dónde sale', () => {
    test('en la app, a la caché y a la ventana de compartir de Android', async () => {
        const { api: a, context } = loadApp();
        const llamadas = [];
        context.Capacitor = {
            isNative: true,
            Plugins: {
                Filesystem: { writeFile: async (o) => { llamadas.push(o); return { uri: 'file:///cache/compartir/x.png' }; } },
                Compartir: { enviar: async (o) => { llamadas.push(o); } },
            },
        };
        context.FileReader = class { readAsDataURL() { this.result = 'data:image/png;base64,QUJD'; queueMicrotask(() => this.onloadend()); } };
        const donde = await a.entregarLamina(new Blob(['x'], { type: 'image/png' }), 'x.png');
        assert.equal(donde, null);
        assert.equal(llamadas[0].path, 'compartir/x.png');
        assert.equal(llamadas[0].directory, 'CACHE');
        assert.equal(llamadas[0].data, 'QUJD');
        assert.equal(llamadas[1].uri, 'file:///cache/compartir/x.png');
        assert.equal(llamadas[1].tipo, 'image/png');
    });

    test('sin grabador de H.264 no se ofrece el vídeo', () => {
        const { api: a, context } = loadApp();
        assert.equal(a.formatoDeVideo(), null);
        context.MediaRecorder = { isTypeSupported: (f) => f.includes('avc1') };
        assert.match(a.formatoDeVideo(), /^video\/mp4;codecs=avc1/);
    });
});

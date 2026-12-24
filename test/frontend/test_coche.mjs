/**
 * El coche (plan 30): Android Auto, Bluetooth y volver tras el audio de otra
 * app. Lo nativo se prueba en el emulador de coche de Google; aquí, lo que la
 * web le cuenta al servicio y lo que hace cuando le llega algo de él.
 */

import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { codigoCliente, leer } from './fuentes.mjs';

globalThis.navigator ??= { userAgent: 'node' };

const llamadas = [];
globalThis.Capacitor = {
    platform: 'android',
    Plugins: {
        MediaSession: {
            setMetadata: async () => {},
            setPositionState: async () => {},
            setPlaybackState: async (e) => { llamadas.push(['estado', e]); },
            setActionHandler: async () => {},
        },
    },
};

const { NativeMediaSession, esIOS } = await import('../../frontend/src/native/media-session.js');
const APP = codigoCliente();
const COCHE = leer('frontend/src/features/player/coche.js');
// El módulo importa la biblioteca entera, que necesita el DOM: se evalúan solo sus funciones puras
const { ventanaDeCola, conLaBiblioteca, ANTERIORES, SIGUIENTES } = await import(`data:text/javascript,${encodeURIComponent(
    COCHE.replace(/^import .*$/gm, '').replace(/^/, 'const gananciaSonoridad = (l) => (l ? 0.5 : 1);\n'),
)}`);

const cancion = (n, mas = {}) => ({ src: `s${n}`, title: `T${n}`, channel: 'C', localPath: `YTMusic/${n}.m4a`, ...mas });
const cola = (n) => Array.from({ length: n }, (_, i) => cancion(i));

describe('la cola que se guarda para cuando la app se cierra', () => {
    test('unas de antes, la que suena y las siguientes, con su sitio', () => {
        const v = ventanaDeCola({ cola: cola(500), indice: 200 });
        assert.equal(v.canciones.length, ANTERIORES + 1 + SIGUIENTES);
        assert.equal(v.canciones[v.indice].src, 's200');
        assert.equal(v.src, 's200');
    });

    test('las de «a continuación» van justo después de la que suena', () => {
        const v = ventanaDeCola({ cola: cola(3), indice: 0, siguientes: [cancion('x')] });
        assert.deepEqual(v.canciones.map((c) => c.src), ['s0', 'sx', 's1', 's2']);
    });

    test('sin las de la nube: con la app cerrada no se pueden preparar', () => {
        const v = ventanaDeCola({ cola: [cancion(0), { src: 'nube://abc', title: 'N' }, cancion(2)], indice: 2 });
        assert.deepEqual(v.canciones.map((c) => c.src), ['s0', 's2']);
        assert.equal(v.indice, 1);
    });

    test('la carátula en base64 no viaja, y el volumen igualado sí', () => {
        const v = ventanaDeCola({ cola: [cancion(0, { thumbnail: 'data:image/jpeg;base64,xx', loudness: { lufs: -10 } })], indice: 0 });
        assert.equal('thumbnail' in v.canciones[0], false);
        assert.equal(v.canciones[0].ganancia, 0.5);
        assert.equal(ventanaDeCola({ cola: [cancion(0, { loudness: { lufs: -10 } })], indice: 0, igualar: false }).canciones[0].ganancia, 1);
    });

    test('sin nada sonando no hay nada que guardar', () => {
        assert.equal(ventanaDeCola({ cola: [], indice: 0 }), null);
    });
});

describe('lo que llega del coche', () => {
    test('se reproduce la canción de la biblioteca, no la copia recortada', () => {
        const entera = cancion(1, { videoId: 'v1', loudness: { lufs: -9 } });
        assert.deepEqual(conLaBiblioteca([{ src: 's1' }, { src: 'otra' }], [entera]), [entera, { src: 'otra' }]);
    });

    test('primero se escucha y después se toma el relevo: lo elegido entre medias no se pierde', () => {
        assert.ok(COCHE.indexOf("{ action: 'ponercola' }") < COCHE.indexOf('servicio.tomarRelevo()'));
    });

    test('se carga aparte y solo en la APK', () => {
        assert.match(APP, /if \(isNative\(\)\) import\('\.\/features\/player\/coche\.js'\)/);
    });

    test('los botones se registran al arrancar, antes de que suene nada', () => {
        assert.match(APP, /if \(NativeMediaSession\.isAvailable\(\)\) registrarBotones\(\);/);
    });
});

describe('volver tras el audio de otra app', () => {
    beforeEach(() => { llamadas.length = 0; });

    test('el servicio sabe si la pausa la ha hecho el sistema', async () => {
        await NativeMediaSession.setPlaybackState('paused', { esperar: true });
        await NativeMediaSession.setPlaybackState('paused');
        assert.deepEqual(llamadas.map(([, e]) => e.esperar), [true, false]);
    });

    test('una pausa del usuario o el final de la canción no esperan, y el ajuste lo apaga', () => {
        assert.match(APP, /anunciarEstado\('paused', !pausaPedida && !audio\.ended && ajustesReproduccion\(\)\.reanudar\)/);
        const pausa = APP.slice(APP.indexOf('    function pause() {'));
        assert.ok(pausa.indexOf('pausaPedida = true') < pausa.indexOf('audio.pause()'), 'hay que apuntarlo antes de pausar');
    });
});

describe('CarPlay y el iPhone', () => {
    test('se reconocen el iPhone y el iPad, y no un Mac ni un Android', () => {
        assert.ok(esIOS({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }));
        assert.ok(esIOS({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 }));
        assert.ok(!esIOS({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 0 }));
        assert.ok(!esIOS({ userAgent: 'Mozilla/5.0 (Linux; Android 14)' }));
    });
});

describe('la app de Android', () => {
    const MANIFIESTO = leer('mobile/android/app/src/main/AndroidManifest.xml');
    const SERVICIO = leer('mobile/android/app/src/main/java/es/dannarita/music/MusicaService.java');

    test('se declara para Android Auto', () => {
        assert.match(MANIFIESTO, /com\.google\.android\.gms\.car\.application/);
        assert.match(MANIFIESTO, /android\.media\.browse\.MediaBrowserService/);
        assert.match(leer('mobile/android/app/src/main/res/xml/automotive_app_desc.xml'), /<uses name="media" \/>/);
    });

    test('atiende el botón de reproducir con la app cerrada, y se pone en primer plano lo primero', () => {
        assert.match(MANIFIESTO, /androidx\.media\.session\.MediaButtonReceiver/);
        const inicio = SERVICIO.slice(SERVICIO.indexOf('public int onStartCommand'));
        assert.ok(inicio.indexOf('ponerEnPrimerPlano()') < inicio.indexOf('handleIntent'));
    });

    test('se pausa si se corta el Bluetooth', () => {
        assert.match(SERVICIO, /ACTION_AUDIO_BECOMING_NOISY\.equals\(i\.getAction\(\)\)\) pausar\(\)/);
    });

    test('los textos del coche están en los seis idiomas', () => {
        const claves = (q) => [...leer(`mobile/android/app/src/main/res/values${q}/coche.xml`).matchAll(/name="(coche_\w+)"/g)].map((m) => m[1]);
        const base = claves('');
        assert.ok(base.length > 10);
        for (const q of ['-es', '-fr', '-de', '-pt', '-zh']) assert.deepEqual(claves(q), base);
    });
});

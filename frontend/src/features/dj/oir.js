/**
 * El micrófono del DJ (plan 32, fase 3): graba hasta que se deja de hablar y lo
 * manda a que lo pasen a texto. La pantalla está en microfono.js.
 *
 * Solo graba mientras se ve la pantalla de escuchar; al acabar, el micrófono se
 * suelta en el acto. El audio no se guarda, ni aquí ni en la nube.
 */

import { apiBase } from '../../config/env.js';
import { TOPE_MS, esperaTras, nuevoSilencio } from './silencio.js';

const CADA_MS = 50;
const ESPERA_MS = 15_000;
/** La primera mirada: antes no puede haber acabado nadie. */
const PRIMERA_MS = 2_500;
const SIN_PALABRAS_MS = 1_200;
const ENTRE_MIRADAS_MS = 300;
const ESPERA_MIRADA_MS = 4_500;
/** La grabadora entrega el sonido con este retraso: lo callado es más de lo que se ve en el trozo. */
const RETRASO_MS = 450;
// El primero que sepa grabar este navegador: webm en Chrome y Firefox, mp4 en Safari
const TIPOS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

/** Lo que falla se dice con una clave de textos-dj.js. */
export class NoOigo extends Error {
    constructor(clave) { super(clave); this.clave = clave; }
}

/** Un pitido corto: quien conduce sabe sin mirar cuándo se le escucha y cuándo ya no. */
function pitido(ctx, desde, hasta) {
    const tono = ctx.createOscillator();
    const volumen = ctx.createGain();
    const t = ctx.currentTime;
    tono.frequency.setValueAtTime(desde, t);
    tono.frequency.setValueAtTime(hasta, t + 0.07);
    volumen.gain.setValueAtTime(0.0001, t);
    volumen.gain.exponentialRampToValueAtTime(0.18, t + 0.015);
    volumen.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    tono.connect(volumen).connect(ctx.destination);
    tono.start(t);
    tono.stop(t + 0.16);
}

/** Lo que mide el nivel: solo la banda de la voz, que el motor y el viento van por debajo. */
function medidor(ctx, flujo) {
    const filtro = (type, frequency) => new BiquadFilterNode(ctx, { type, frequency });
    const analizador = new AnalyserNode(ctx, { fftSize: 2048 });
    ctx.createMediaStreamSource(flujo).connect(filtro('highpass', 500)).connect(filtro('highpass', 500)).connect(filtro('lowpass', 3400)).connect(analizador);
    const muestras = new Float32Array(analizador.fftSize);
    return () => {
        analizador.getFloatTimeDomainData(muestras);
        return Math.sqrt(muestras.reduce((s, v) => s + v * v, 0) / muestras.length);
    };
}

/** Cinco bandas de la voz, de graves a agudos, en Hz. */
const BANDAS = [[110, 320], [320, 640], [640, 1200], [1200, 2200], [2200, 4000]];

/** Lo que suena ahora en cada banda, de 0 a 1: es para dibujarlo, no decide nada. */
function espectro(ctx, flujo) {
    const analizador = new AnalyserNode(ctx, { fftSize: 1024, smoothingTimeConstant: 0.55 });
    ctx.createMediaStreamSource(flujo).connect(analizador);
    const datos = new Uint8Array(analizador.frequencyBinCount), hz = ctx.sampleRate / analizador.fftSize;
    return () => {
        analizador.getByteFrequencyData(datos);
        return BANDAS.map(([a, b]) => {
            const trozo = datos.subarray(Math.floor(a / hz), Math.ceil(b / hz));
            const media = trozo.reduce((s, v) => s + v, 0) / trozo.length / 255;
            return Math.min(1, Math.max(0, (media - 0.3) / 0.42)) ** 1.2;
        });
    };
}

/**
 * Empieza a grabar. `alAbrir` avisa de que ya se escucha y recibe una función
 * con las bandas de la voz en ese momento. Devuelve { hecho, listo(), cancelar() }: `hecho`
 * es { audio, texto }, con el texto si ya se sabe entero, o null si se cancela.
 */
export function grabar({ alAbrir = () => {} } = {}) {
    // Antes de cualquier espera: Safari solo deja sonar lo que se abre en el propio toque
    const ctx = new AudioContext();
    let flujo = null;
    let grabadora = null;
    let reloj = 0;
    let cancelado = false;

    const soltar = () => {
        clearInterval(reloj);
        flujo?.getTracks().forEach((t) => t.stop());
        setTimeout(() => ctx.close().catch(() => {}), 300);     // que acabe el pitido
    };
    const mirando = new AbortController();
    const parar = () => { if (grabadora?.state === 'recording') grabadora.stop(); };

    const hecho = (async () => {
        try {
            flujo = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
        } catch (err) {
            soltar();
            if (cancelado) return null;
            throw new NoOigo(err.name === 'NotAllowedError' ? 'sinPermiso' : 'sinMicrofono');
        }
        if (cancelado) { soltar(); return null; }
        const trozos = [];
        const mimeType = TIPOS.find((t) => MediaRecorder.isTypeSupported(t));
        grabadora = new MediaRecorder(flujo, { mimeType, audioBitsPerSecond: 32_000 });
        grabadora.addEventListener('dataavailable', (ev) => { if (ev.data.size) trozos.push(ev.data); });
        const parada = new Promise((si) => { grabadora.addEventListener('stop', si, { once: true }); });
        await ctx.resume().catch(() => {});
        pitido(ctx, 660, 880);
        grabadora.start();
        alAbrir(espectro(ctx, flujo));

        const nivel = medidor(ctx, flujo);
        const silencio = nuevoSilencio();
        const desde = performance.now();
        let antes = desde;
        let nadie = false;
        // Lo que se lleva entendido; null cuando la nube no contesta y manda el nivel
        let dicho = '';
        let texto = '';

        const hastaAhora = async () => {
            const trozo = new Promise((si) => { grabadora.addEventListener('dataavailable', si, { once: true }); });
            grabadora.requestData();
            await trozo;
            return new Blob(trozos, { type: grabadora.mimeType });
        };
        /** Pregunta de cuándo es la última palabra, justo cuando ya podría ser la de cierre. */
        const vigilar = async () => {
            let proxima = PRIMERA_MS;
            let repasada = false;
            while (dicho !== null) {
                await new Promise((si) => { setTimeout(si, desde + proxima - performance.now()); });
                if (grabadora.state !== 'recording') return;
                const cuando = performance.now() - desde;
                const r = await preguntar(await hastaAhora(), mirando, ESPERA_MIRADA_MS);
                if (grabadora.state !== 'recording') return;
                if (r.callado === undefined) throw new Error('sin la última palabra');
                dicho = r.texto;
                const ahora = performance.now() - desde;
                if (!r.texto || r.callado === null) { proxima = ahora + SIN_PALABRAS_MS; continue; }
                const callado = r.callado * 1000 + RETRASO_MS;
                const espera = esperaTras(r.texto);
                if (callado < espera) {
                    proxima = Math.max(cuando - callado + espera + CADA_MS, ahora + ENTRE_MIRADAS_MS);
                    repasada = false;
                } else if (silencio.suena() && !repasada) {
                    // Ha vuelto a hablar mientras se preguntaba: una mirada más
                    proxima = ahora + ENTRE_MIRADAS_MS;
                    repasada = true;
                } else {
                    texto = r.texto;
                    parar();
                    return;
                }
            }
        };
        vigilar().catch((err) => { if (!mirando.signal.aborted) console.warn('[DJ] fin por el nivel:', err.message); dicho = null; });

        reloj = setInterval(() => {
            const ahora = performance.now();
            const n = nivel();
            const que = silencio.mirar(n, ahora - antes);
            antes = ahora;
            if (que === 'sigue') return;
            // Con palabras entendidas, el nivel no corta: puede ser ruido, o alguien que habla bajo
            if (dicho && ahora - desde < TOPE_MS) return;
            nadie = que === 'nada';
            parar();
        }, CADA_MS);
        await parada;
        if (!cancelado) pitido(ctx, 880, 660);
        mirando.abort();
        soltar();
        if (cancelado) return null;
        if (nadie) throw new NoOigo('noOido');
        return { audio: new Blob(trozos, { type: grabadora.mimeType }), texto };
    })();

    return { hecho, listo: parar, cancelar: () => { cancelado = true; parar(); } };
}

const enBase64 = (blob) => new Promise((si, no) => {
    const lector = new FileReader();
    lector.onload = () => si(String(lector.result).split(',')[1] ?? '');
    lector.onerror = () => no(lector.error);
    lector.readAsDataURL(blob);
});

/** { texto, callado } de una grabación, entera o a medias. */
async function preguntar(audio, corte, ms) {
    const reloj = setTimeout(() => corte.abort(), ms);
    try {
        // En base64 y no el fichero tal cual: en la app, las peticiones pasan por Android y solo así llega entero
        const res = await fetch(`${apiBase()}/api/dj/oir`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: corte.signal, body: JSON.stringify({ audio: await enBase64(audio) }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
    } finally {
        clearTimeout(reloj);
    }
}

/** El texto de una grabación. */
export async function transcribir(audio, corte = new AbortController()) {
    let texto;
    try {
        ({ texto } = await preguntar(audio, corte, ESPERA_MS));
    } catch (err) {
        console.warn('[DJ] sin oído:', err.message);
        throw new NoOigo('noPuedoOir');
    }
    if (!texto) throw new NoOigo('noOido');
    return texto;
}

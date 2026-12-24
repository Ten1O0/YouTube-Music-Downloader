/**
 * El micrófono del DJ (plan 32, fase 3): graba hasta que se deja de hablar y lo
 * manda a que lo pasen a texto. La pantalla está en microfono.js.
 *
 * Solo graba mientras se ve la pantalla de escuchar; al acabar, el micrófono se
 * suelta en el acto. El audio no se guarda, ni aquí ni en la nube.
 */

import { apiBase } from '../../config/env.js';
import { nuevoSilencio } from './silencio.js';

const CADA_MS = 50;
const ESPERA_MS = 15_000;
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

/**
 * Empieza a grabar. `alAbrir` avisa de que ya se escucha, y `alNivel` recibe de 0
 * a 1 lo fuerte que se habla. Devuelve { hecho, listo(), cancelar() }: `hecho`
 * es el audio, o null si se cancela.
 */
export function grabar({ alAbrir = () => {}, alNivel = () => {} } = {}) {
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
        alAbrir();

        const nivel = medidor(ctx, flujo);
        const silencio = nuevoSilencio();
        let antes = performance.now();
        let nadie = false;
        reloj = setInterval(() => {
            const ahora = performance.now();
            const n = nivel();
            alNivel(Math.min(1, n * 9));
            const que = silencio.mirar(n, ahora - antes);
            antes = ahora;
            if (que === 'sigue') return;
            nadie = que === 'nada';
            parar();
        }, CADA_MS);
        await parada;
        if (!cancelado) pitido(ctx, 880, 660);
        soltar();
        if (cancelado) return null;
        if (nadie) throw new NoOigo('noOido');
        return new Blob(trozos, { type: grabadora.mimeType });
    })();

    return { hecho, listo: parar, cancelar: () => { cancelado = true; parar(); } };
}

const enBase64 = (blob) => new Promise((si, no) => {
    const lector = new FileReader();
    lector.onload = () => si(String(lector.result).split(',')[1] ?? '');
    lector.onerror = () => no(lector.error);
    lector.readAsDataURL(blob);
});

/** El texto de una grabación. */
export async function transcribir(audio, corte = new AbortController()) {
    const reloj = setTimeout(() => corte.abort(), ESPERA_MS);
    let texto;
    try {
        // En base64 y no el fichero tal cual: en la app, las peticiones pasan por Android y solo así llega entero
        const res = await fetch(`${apiBase()}/api/dj/oir`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: corte.signal, body: JSON.stringify({ audio: await enBase64(audio) }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        ({ texto } = await res.json());
    } catch (err) {
        console.warn('[DJ] sin oído:', err.message);
        throw new NoOigo('noPuedoOir');
    } finally {
        clearTimeout(reloj);
    }
    if (!texto) throw new NoOigo('noOido');
    return texto;
}

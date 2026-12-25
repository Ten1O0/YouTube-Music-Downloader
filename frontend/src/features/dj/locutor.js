/**
 * El DJ habla (plan 32, fase 4): al empezar cada estilo, cuando recuerda que
 * algo se puede descargar y si no puede con lo que se le ha pedido hablando.
 *
 * Habla encima de la canción, que suena ya pero muy bajita, y la música sube en
 * cuanto calla: no hay hueco entre lo uno y lo otro. La frase del estilo que
 * viene se pide por adelantado, así que al empezar ya está.
 *
 * - Nunca deja la música baja: si la voz falla, se corta o tarda, vuelve a su
 *   sitio. Pausar o pasar de canción la calla.
 * - En el iPhone una web no puede cambiar el volumen, y hablaría con la canción
 *   a tope: allí el DJ solo escribe.
 * - La voz (Dora) habla castellano: en los demás idiomas, también solo escribe.
 */

import { apiBase } from '../../config/env.js';
import { i18n } from '../../i18n/language-manager.js';
import { PlayerModule } from '../player/player.js';
import { leerAjustesDj } from './ajustes-dj.js';
import { dichoDeBloque, fraseDeConsejo } from './frases.js';
import { alCambiarDj, estadoDj } from './motor.js';

/** La música, mientras habla: se oye que hay canción, sin estorbar. */
export const FONDO = 0.14;
const BAJA_MS = 250;
const SUBE_MS = 550;
/** La música empieza a subir con la última sílaba, no después. */
const ANTES_DE_ACABAR_S = 0.18;
/** Una frase que llega más tarde ya no viene a cuento. */
const TARDE_MS = 6_000;
const GUARDADAS = 12;

const voz = new Audio();
const frases = new Map();   // texto → promesa de su URL (o null)
const presentados = new WeakSet();
let conVoz = true;
let turno = 0;
let nivel = 1;
let rampa = 0;
let hablando = false;

/** ¿Se puede bajar el volumen de un <audio>? En el iPhone, no: se queda siempre en 1. */
const volumenLibre = (() => { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5; })();
const habla = () => conVoz && volumenLibre && i18n.currentLang === 'es';

function ponerNivel(v) {
    nivel = v;
    PlayerModule.atenuar(v);
}

/** Lleva la música a `hasta` en `ms`. Por la hora y no por pasos: con la pantalla apagada los temporizadores llegan tarde. */
function llevarMusica(hasta, ms) {
    clearInterval(rampa);
    if (!ms || nivel === hasta) { ponerNivel(hasta); return; }
    const desde = nivel;
    const t0 = performance.now();
    rampa = setInterval(() => {
        const x = Math.min(1, (performance.now() - t0) / ms);
        // Suave al salir del fondo y con ganas al final: el oído lo nota parejo
        ponerNivel(desde + (hasta - desde) * (hasta > desde ? x * x : x));
        if (x === 1) clearInterval(rampa);
    }, 25);
}

async function pedirVoz(texto) {
    try {
        const res = await fetch(`${apiBase()}/api/dj/voz`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto }),
        });
        return res.ok ? URL.createObjectURL(await res.blob()) : null;
    } catch {
        return null;
    }
}

/** La voz de una frase, una sola vez aunque se pida varias. */
function vozDe(texto) {
    if (!frases.has(texto)) {
        frases.set(texto, pedirVoz(texto).then((url) => { if (!url) frases.delete(texto); return url; }));
        if (frases.size > GUARDADAS) {
            const [vieja, promesa] = frases.entries().next().value;
            frases.delete(vieja);
            promesa.then((url) => { if (url) URL.revokeObjectURL(url); });
        }
    }
    return frases.get(texto);
}

function terminar(ms = SUBE_MS) {
    if (!hablando) return;
    hablando = false;
    llevarMusica(1, ms);
}

/** Calla ya, y la música vuelve a su sitio. */
export function callar() {
    turno++;
    voz.pause();
    terminar(120);
}

export async function decir(texto) {
    if (!habla()) return;
    callar();
    const mio = turno;
    const t0 = performance.now();
    const url = await vozDe(texto);
    if (mio !== turno || !url || PlayerModule.tiempo().parado) return;
    const espera = performance.now() - t0;
    if (espera > TARDE_MS) return;
    hablando = true;
    voz.src = url;
    voz.volume = PlayerModule.volumen();
    // Con la frase ya lista, la canción empieza baja; si ya sonaba, baja deprisa
    llevarMusica(FONDO, PlayerModule.tiempo().va < 0.3 ? 0 : BAJA_MS);
    try {
        await voz.play();
    } catch (err) {
        console.warn('[DJ] No pudo hablar:', err?.message);
        if (mio === turno) terminar();
    }
}

voz.addEventListener('timeupdate', () => { if (hablando && voz.duration - voz.currentTime < ANTES_DE_ACABAR_S) terminar(); });
for (const ev of ['ended', 'error', 'pause']) voz.addEventListener(ev, () => terminar());

// Pausar la música calla al DJ. La pausa del final de una canción no cuenta
for (const id of ['mainAudio', 'deckAudio']) {
    document.getElementById(id)?.addEventListener('pause', (ev) => {
        if (hablando && ev.target.id === 'mainAudio' && !ev.target.ended) callar();
    });
}

document.addEventListener('cancion-nueva', () => {
    const { activo, bloque, consejo } = estadoDj();
    callar();
    if (!activo || !bloque) return;
    if (!presentados.has(bloque)) {
        presentados.add(bloque);
        decir(dichoDeBloque(bloque));
    } else if (consejo) decir(fraseDeConsejo(consejo));
});

alCambiarDj(({ activo, proximo }) => {
    if (!activo) { callar(); return; }
    // La del estilo que viene, por adelantado
    if (proximo && habla() && !presentados.has(proximo)) vozDe(dichoDeBloque(proximo));
});

const leer = (a) => { conVoz = a.voz; if (!conVoz) callar(); };
leerAjustesDj().then(leer);
document.addEventListener('dj-ajustes', (ev) => leer(ev.detail));

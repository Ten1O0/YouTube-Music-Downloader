/**
 * Lo que se comparte de «Tu año en un disco» (planes 17 y 35): una imagen de
 * 1080 × 1920, el formato de las historias, o el mismo disco girando en vídeo.
 *
 * - En la app, por la ventana de compartir de Android (CompartirPlugin.java).
 * - En el móvil desde la web, por la del navegador; en el ordenador se descarga.
 *
 * Solo lleva lo que se ve: ni el correo ni la foto de la cuenta. Todo el texto va
 * con `fillText`, que no interpreta nada, y no hay carátulas: una de otro sitio
 * dejaría el lienzo sin poder exportarse.
 */

import { isNative } from '../../config/env.js';
import { entregarFichero } from '../download/save.js';
import { pintarDisco } from './disco.js';
import { escribirTitular, FUENTE_ANIO } from './letras.js';
import { titularFinal } from './pantallas.js';

export const ANCHO = 1080;
export const ALTO = 1920;
const MARGEN = 84;
const DISCO = { x: ANCHO / 2, y: 610, R: 456 };
const VIDEO = { segundos: 6, cuadros: 30, bits: 8_000_000 };
/** Solo H.264: es lo que aceptan los estados y las historias de las demás apps. */
const FORMATOS_VIDEO = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E028', 'video/mp4;codecs=avc1'];

/** El formato en que este dispositivo graba vídeo, o null si no puede. */
export const formatoDeVideo = () => FORMATOS_VIDEO.find((f) => globalThis.MediaRecorder?.isTypeSupported?.(f)) ?? null;

/** Texto recortado con puntos suspensivos si no cabe en `ancho`. Pura. */
export function recortar(ctx, texto, ancho) {
    let corto = String(texto ?? '');
    if (ctx.measureText(corto).width <= ancho) return corto;
    while (corto.length > 1 && ctx.measureText(`${corto}…`).width > ancho) corto = corto.slice(0, -1);
    return `${corto.trimEnd()}…`;
}

/** Dibuja la lámina en un lienzo de ANCHO × ALTO. `giro` la anima en el vídeo. */
export function dibujarLamina(ctx, { surcos, h, tono: [fondo, tinta], animal, giro = 0 }) {
    ctx.fillStyle = fondo;
    ctx.fillRect(0, 0, ANCHO, ALTO);
    pintarDisco(ctx, surcos, { ...DISCO, giro, etiqueta: fondo, fuente: FUENTE_ANIO });

    ctx.fillStyle = tinta;
    const ancho = ANCHO - MARGEN * 2;
    let y = escribirTitular(ctx, titularFinal(h, surcos), { x: MARGEN, y: 1160, ancho, alto: 350 }) + 66;
    const lineas = [
        [surcos.canciones[0]?.cancion, 750],
        [h.t('final_tiempo', { tiempo: h.unir(h.rato(surcos.total)) }), 500],
        [h.t(animal).replace(/-\|/g, '').replace(/\|/g, ' '), 500],
    ];
    for (const [texto, peso] of lineas) {
        if (!texto) continue;
        ctx.font = `${peso} 44px ${FUENTE_ANIO}`;
        ctx.fillText(recortar(ctx, texto, ancho), MARGEN, y);
        y += 62;
    }
    ctx.font = `650 34px ${FUENTE_ANIO}`;
    ctx.fillText('music.dannarita.com', MARGEN, ALTO - 76);
}

function nuevoLienzo() {
    const lienzo = document.createElement('canvas');
    lienzo.width = ANCHO;
    lienzo.height = ALTO;
    return lienzo;
}

/** La imagen, en PNG. */
async function hacerImagen(datos) {
    const lienzo = nuevoLienzo();
    dibujarLamina(lienzo.getContext('2d'), datos);
    const blob = await new Promise((listo) => { lienzo.toBlob(listo, 'image/png'); });
    if (!blob) throw new Error('El lienzo no se pudo exportar');
    return blob;
}

/** El vídeo: una vuelta entera del disco, para que al repetirse no se note el corte. */
async function hacerVideo(datos) {
    const lienzo = nuevoLienzo();
    const ctx = lienzo.getContext('2d');
    dibujarLamina(ctx, datos);
    const grabadora = new MediaRecorder(lienzo.captureStream(VIDEO.cuadros), { mimeType: formatoDeVideo(), videoBitsPerSecond: VIDEO.bits });
    const trozos = [];
    grabadora.ondataavailable = (ev) => { if (ev.data.size) trozos.push(ev.data); };
    const acabada = new Promise((listo, falla) => { grabadora.onstop = listo; grabadora.onerror = (ev) => falla(ev.error ?? new Error('MediaRecorder')); });
    grabadora.start();
    const inicio = performance.now();
    await new Promise((listo) => {
        const tic = setInterval(() => {
            const t = (performance.now() - inicio) / 1000;
            if (t >= VIDEO.segundos) { clearInterval(tic); listo(); return; }
            dibujarLamina(ctx, { ...datos, giro: (t / VIDEO.segundos) * Math.PI * 2 });
        }, 1000 / VIDEO.cuadros);
    });
    grabadora.stop();
    await acabada;
    const blob = new Blob(trozos, { type: 'video/mp4' });
    if (!blob.size) throw new Error('El vídeo salió vacío');
    return blob;
}

/** Base64 de un blob, sin la cabecera `data:`, que es lo que quiere Filesystem. */
async function aBase64(blob) {
    const lector = new FileReader();
    const texto = await new Promise((listo, falla) => {
        lector.onloadend = () => listo(String(lector.result ?? ''));
        lector.onerror = () => falla(lector.error ?? new Error('FileReader'));
        lector.readAsDataURL(blob);
    });
    return texto.slice(texto.indexOf(',') + 1);
}

/** Lo entrega por donde toque. Devuelve dónde quedó, o null si se ha compartido (o se ha cancelado). */
export async function entregarLamina(blob, nombre) {
    const plugins = globalThis.Capacitor?.Plugins;
    if (isNative() && plugins?.Filesystem && plugins.Compartir) {
        const { uri } = await plugins.Filesystem.writeFile({ path: `compartir/${nombre}`, data: await aBase64(blob), directory: 'CACHE', recursive: true });
        await plugins.Compartir.enviar({ uri, tipo: blob.type });
        return null;
    }
    // En un ordenador, la ventana de compartir estorba más que ayuda: se descarga
    const tactil = globalThis.matchMedia?.('(pointer: coarse)').matches;
    const fichero = tactil && typeof File === 'function' ? new File([blob], nombre, { type: blob.type }) : null;
    if (fichero && navigator.canShare?.({ files: [fichero] })) {
        try {
            await navigator.share({ files: [fichero] });
            return null;
        } catch (e) {
            if (e.name === 'AbortError') return null;   // lo ha cancelado
            // NotAllowedError: el vídeo tarda y el permiso del toque caduca. Se descarga
        }
    }
    entregarFichero(blob, nombre);
    return nombre;
}

/** Hace y entrega la imagen o el vídeo. */
export async function compartirDisco({ como, ...datos }) {
    const video = como === 'video';
    const blob = video ? await hacerVideo(datos) : await hacerImagen(datos);
    return entregarLamina(blob, `music-downloader-${datos.surcos.anio}.${video ? 'mp4' : 'png'}`);
}

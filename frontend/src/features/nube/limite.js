/**
 * Cuántas canciones distintas se pueden escuchar al día sin descargarlas (plan
 * 36). Cada una es una descarga entera de YouTube, que nos bloquea si pedimos
 * demasiado (plan 34), y de lo que va la app es de que la música sea tuya.
 *
 * - Cuentan las que llegan a sonar desde la nube: en una lista, con el DJ, con
 *   la radio o al escuchar antes por la caché. Repetir una no vuelve a contar.
 * - Las que descargas dejan de contar: guardar una devuelve su hueco.
 * - Con cuenta, el doble. El recuento es de este dispositivo y empieza cada día.
 *
 * No es una barrera de seguridad (vive en el dispositivo): contra el abuso está
 * el tope por hora de la nube.
 */

import { StorageModule } from '../../core/storage.js';
import { avisar } from '../../ui/toast.js';
import { auth } from '../auth.js';
import { LibraryModule } from '../library/library.js';
import { suenaDesdeLaNube } from './modelo.js';
import { diaDe } from './recordatorios.js';
import { textoTuyo } from './textos-tuyo.js';

export const AL_DIA = Object.freeze({ sinCuenta: 15, conCuenta: 30 });
/** Cuando quedan estas, se avisa una vez. */
export const AVISO_QUEDAN = 5;
const CLAVE = 'nube_limite';

/** Las de hoy que siguen contando: ni las de otro día ni las que ya has descargado. Pura. */
export function gastadas(estado, dia, descargadas = new Set()) {
    if (estado?.dia !== dia || !Array.isArray(estado.ids)) return [];
    return [...new Set(estado.ids)].filter((id) => typeof id === 'string' && !descargadas.has(id));
}

/**
 * De las que vienen, cuáles se pueden ir preparando: las que ya cuentan y, de
 * las nuevas, tantas como queden. `delante`: todas las de la nube por delante,
 * también las ya preparadas, en orden. Pura.
 */
export function lasQueCaben(delante, usadas, tope) {
    const cuentan = new Set(usadas);
    return delante.filter(({ videoId }) => {
        if (cuentan.has(videoId)) return true;
        if (cuentan.size >= tope) return false;
        cuentan.add(videoId);
        return true;
    });
}

const topeDeHoy = () => (auth.isLoggedIn() ? AL_DIA.conCuenta : AL_DIA.sinCuenta);

/** { tope, usadas, quedan } de hoy. */
export async function cupo() {
    const [estado, biblioteca] = await Promise.all([StorageModule.get(CLAVE).catch(() => null), LibraryModule.getLibrary()]);
    const usadas = gastadas(estado, diaDe(Date.now()), new Set(biblioteca.filter((s) => !s.nube).map((s) => s.videoId)));
    const tope = topeDeHoy();
    return { tope, usadas, quedan: Math.max(0, tope - usadas.length) };
}

/** ¿Puede sonar esta desde la nube? */
export async function cabe(videoId) {
    const { usadas, quedan } = await cupo();
    return quedan > 0 || usadas.includes(videoId);
}

/** Lo que se dice al llegar al límite; sin cuenta, también que con ella son más. */
export function textoLimite() {
    const texto = textoTuyo('limite', { n: topeDeHoy() });
    return auth.isLoggedIn() ? texto : `${texto} ${textoTuyo('limiteCuenta', { n: AL_DIA.conCuenta })}`;
}

/** El error de quien quería ponerla: `limite` para distinguirlo de un fallo. */
export const errorDeLimite = () => Object.assign(new Error('límite de la nube'), { limite: true, code: 'nube_limite', texto: textoLimite(), message: textoLimite() });

let turno = Promise.resolve();

/** Ha empezado a sonar una desde la nube: cuenta para hoy, una sola vez. */
export function contar(videoId) {
    turno = turno.then(async () => {
        const { usadas, tope } = await cupo();
        if (!videoId || usadas.includes(videoId)) return;
        await StorageModule.set(CLAVE, { dia: diaDe(Date.now()), ids: [...usadas, videoId] });
        const quedan = tope - usadas.length - 1;
        if (quedan === AVISO_QUEDAN) avisar(textoTuyo('limiteQuedan', { n: quedan }), { duracion: 6000 });
        // La que suena es la última: quien pone música sola (el DJ) sigue con lo descargado
        if (quedan <= 0) document.dispatchEvent(new CustomEvent('nube-limite'));
    }).catch((e) => console.warn('[Nube] Límite:', e));
    return turno;
}

globalThis.document?.addEventListener('cancion-nueva', (e) => { if (suenaDesdeLaNube(e.detail)) contar(e.detail.videoId); });

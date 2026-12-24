/**
 * El DJ en marcha (plan 32): conoce tu música, encadena bloques en la cola del
 * reproductor y atiende lo que se le pide. Sin pantalla (dj.js): avisa con
 * `alCambiarDj`.
 *
 * La cola es la de siempre: el volante, los auriculares, la pantalla de
 * bloqueo y el coche pasan canciones como con cualquier lista. Poner otra cosa
 * a mano lo apaga.
 *
 * - El primer estilo suena al momento, con algo que ya tienes; lo que se le
 *   parece llega después de la nube y entra detrás.
 * - El siguiente se prepara mientras suena este, y pasa a la cola cuando quedan
 *   dos canciones: así las de la nube llegan preparadas (nube/escuchar.js).
 * - Sin conexión, o con datos y «solo con Wi-Fi», pone solo lo descargado.
 */

import { apiBase } from '../../config/env.js';
import { StorageModule } from '../../core/storage.js';
import { FavoritesModule } from '../favorites/store.js';
import { LibraryModule } from '../library/library.js';
import { CLAVE_CONTADORES } from '../player/listens.js';
import { PlayerModule } from '../player/player.js';
import { ajustesReproduccion } from '../player/settings.js';
import { redMovil } from '../radio/red.js';
import { leerAjustesDj } from './ajustes-dj.js';
import { bloqueDe, completarBloque, conocer, entenderPeticion, MINIMO_BLOQUE, recordar, siguienteBloque } from './bloques.js';

/** Con estas o menos por delante, entra el siguiente estilo en la cola. */
const QUEDAN_POCAS = 2;
/** Lo que se espera a la nube antes de seguir con lo tuyo. */
const ESPERA_MS = 4_000;

const suscritos = new Set();
let e = null;           // el DJ en marcha
let poniendo = false;   // la cola nueva la pone él, no el usuario

const idDe = (s) => s?.videoId || s?.src;

export function alCambiarDj(fn) {
    suscritos.add(fn);
    return () => suscritos.delete(fn);
}
const notificar = () => suscritos.forEach((fn) => { try { fn(estadoDj()); } catch (err) { console.error('[DJ]', err); } });

export function estadoDj() {
    return { activo: Boolean(e), bloque: e?.bloques[e.actual] ?? null, ocupado: e?.ocupado ?? null, soloMias: e?.soloMias ?? false };
}

async function conectividad() {
    if (navigator.onLine === false) return false;
    return !(ajustesReproduccion().radioSoloWifi && await redMovil().catch(() => false));
}

async function conocerTuMusica(conNube) {
    const [biblioteca, contadores, escuchas] = await Promise.all([
        LibraryModule.getLibrary(),
        StorageModule.get(CLAVE_CONTADORES).catch(() => null),
        StorageModule.leerEscuchas().catch(() => []),
    ]);
    return {
        biblioteca,
        yo: conocer({ biblioteca, contadores: contadores ?? {}, escuchas, esFavorita: (s) => FavoritesModule.isFavorite(s.videoId), soloDescargadas: !conNube }),
    };
}

// ── La nube: mezclas y búsquedas ──

async function mezclaDe(semilla) {
    try {
        const res = await fetch(`${apiBase()}/api/radio?semilla=${encodeURIComponent(semilla)}`);
        return res.ok ? (await res.json()).candidatas ?? [] : [];
    } catch {
        return [];
    }
}

async function buscarEnLaNube(texto) {
    try {
        const res = await fetch(`${apiBase()}/api/search`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: texto }),
        });
        return res.ok ? (await res.json()).results ?? [] : [];
    } catch {
        return [];
    }
}

const tope = (promesa, ms, siNo) => Promise.race([promesa, new Promise((ok) => setTimeout(() => ok(siNo), ms))]);

/** Cuántas de las que no tienes: lo elegido en Ajustes, y ninguna sin red o con «Solo las mías». */
const nuevasAhora = (yo) => (yo.soloMias || !yo.conNube ? 'ninguna' : yo.nuevas);

async function completar(yo, bloque) {
    if (!bloque.semillas?.length || nuevasAhora(yo) === 'ninguna') return bloque;
    const mezclas = await Promise.all(bloque.semillas.map(mezclaDe));
    return completarBloque(bloque, mezclas, { biblioteca: yo.biblioteca, sonadas: yo.memoria.sonadas, nuevas: yo.nuevas });
}

/** ¿Hay ya bloque de sobra para ponerlo? Uno de un artista con pocas tuyas, solo si lo pediste. */
const llega = (b) => b.canciones.length >= MINIMO_BLOQUE;

function elegirSiguiente(yo) {
    const nuevas = nuevasAhora(yo);
    const { bloque, turno } = siguienteBloque(yo.yo, {
        turno: yo.turno, ...yo.memoria, ultimo: yo.bloques.at(-1)?.tipo ?? null,
        soloMias: nuevas === 'ninguna', muchas: nuevas === 'muchas',
    });
    yo.turno = turno;
    return bloque;
}

/** El siguiente estilo, ya completo. Si la nube no da para uno, prueba con el que le sigue. */
async function crearSiguiente(yo) {
    for (let intento = 0; intento < 4; intento++) {
        const bloque = elegirSiguiente(yo);
        if (!bloque) return null;
        const listo = await completar(yo, bloque);
        if (llega(listo) || bloque.tipo === 'mezcla') return listo;
    }
    return bloqueDe('fijas', yo.yo, yo.memoria);
}

const preparar = (yo) => (yo.siguiente ??= crearSiguiente(yo).catch((err) => { console.warn('[DJ]', err); return null; }));

// ── En la cola ──

/** Sin las que ya han sonado mientras se preparaba (si quedan bastantes) y empezando por una que suene al momento. */
function repasar(yo, bloque) {
    const frescas = bloque.canciones.filter((s) => !yo.memoria.sonadas.has(idDe(s)));
    const canciones = frescas.length >= MINIMO_BLOQUE ? frescas : [...bloque.canciones];
    // Y que no sea la que está sonando: «Otro estilo» tiene que cambiar la canción
    const sonando = idDe(PlayerModule.cancionActual());
    const otra = canciones.findIndex((s) => !s.nube && idDe(s) !== sonando);
    const i = otra >= 0 ? otra : canciones.findIndex((s) => idDe(s) !== sonando);
    if (i > 0) canciones.unshift(...canciones.splice(i, 1));
    return { ...bloque, canciones };
}

function apuntar(yo, bloque) {
    yo.memoria = recordar(yo.memoria, bloque, yo.yo.canciones.length);
    yo.bloques.push(bloque);
}

/** Cuando quedan pocas, el siguiente estilo entra detrás. */
async function seguir(yo) {
    const { queue, currentIndex } = PlayerModule.getQueueState();
    if (queue.length - 1 - currentIndex > QUEDAN_POCAS || yo.encolando || yo.actual < yo.bloques.length - 1) return;
    yo.encolando = true;
    const preparado = await preparar(yo);
    yo.encolando = false;
    if (e !== yo || !preparado || yo.actual < yo.bloques.length - 1) return;
    yo.siguiente = null;
    const bloque = repasar(yo, preparado);
    apuntar(yo, bloque);
    PlayerModule.alargarCola(bloque.canciones);
}

/** Pasa ya a este estilo: lo que quedaba del anterior se cae de la cola. */
function cambiarA(yo, bloque) {
    yo.bloques.length = yo.actual + 1;
    const listo = repasar(yo, bloque);
    apuntar(yo, listo);
    // Desde ya: una de la nube tarda en empezar, y se vería con el estilo de antes
    yo.actual = yo.bloques.length - 1;
    PlayerModule.alargarCola(listo.canciones, { sustituir: true });
    PlayerModule.next();
}

function empezarCon(yo, bloque) {
    e = yo;
    yo.bloques = [];
    yo.actual = 0;
    apuntar(yo, repasar(yo, bloque));
    // Por orden: con el aleatorio puesto, un estilo se mezclaría con el siguiente
    if (PlayerModule.isShuffled()) PlayerModule.toggleShuffle();
    const cola = [...yo.bloques[0].canciones];
    poniendo = true;
    try { PlayerModule.play(cola[0], cola, 0); } finally { poniendo = false; }
    notificar();
}

/** Lo que llega de la nube para el estilo que ya suena entra detrás de lo que hay. */
async function ampliar(yo, bloque) {
    const lleno = await completar(yo, bloque);
    if (e !== yo || lleno === bloque || yo.bloques[yo.actual] !== bloque || yo.actual < yo.bloques.length - 1) return;
    const sonando = idDe(PlayerModule.cancionActual());
    const { queue, currentIndex } = PlayerModule.getQueueState();
    const yaPuestas = new Set(queue.slice(0, currentIndex + 1).map(idDe));
    Object.assign(bloque, { canciones: [...bloque.canciones.filter((s) => yaPuestas.has(idDe(s))), ...lleno.canciones.filter((s) => !yaPuestas.has(idDe(s)) && idDe(s) !== sonando)] });
    yo.memoria = recordar(yo.memoria, bloque, yo.yo.canciones.length);
    PlayerModule.alargarCola(bloque.canciones.filter((s) => !yaPuestas.has(idDe(s))), { sustituir: true });
    notificar();
}

async function nuevoDj() {
    const [conNube, { nuevas }] = await Promise.all([conectividad(), leerAjustesDj()]);
    return {
        ...(await conocerTuMusica(conNube)), conNube, nuevas, soloMias: false, turno: 0, actual: 0, bloques: [],
        memoria: { sonadas: new Set(), artistasPuestos: new Set() }, siguiente: null, encolando: false, ocupado: null,
    };
}

/** Enciende el DJ. Devuelve false si no hay música con la que empezar. */
export async function ponerDj() {
    const yo = await nuevoDj();
    const bloque = elegirSiguiente(yo);
    if (!bloque) return false;
    empezarCon(yo, bloque);
    ampliar(yo, yo.bloques[0]).catch((err) => console.warn('[DJ]', err));
    return true;
}

/** «Otro estilo»: el que ya estaba preparado o, si la nube tarda, uno de lo tuyo. */
export async function otroEstilo() {
    const yo = e;
    if (!yo || yo.ocupado) return;
    const encolado = yo.bloques[yo.actual + 1];
    if (encolado) { cambiarA(yo, encolado); return; }
    yo.ocupado = { clave: 'cambio' };
    notificar();
    let bloque = await tope(preparar(yo), ESPERA_MS, null);
    if (e !== yo) return;
    if (bloque) yo.siguiente = null;
    else bloque = elegirSiguiente({ ...yo, soloMias: true, turno: yo.turno });
    yo.ocupado = null;
    if (bloque) cambiarA(yo, bloque);
    notificar();
}

const bonito = (texto) => texto.trim().replace(/\s+/g, ' ').slice(0, 60);

async function bloqueDePeticion(yo, texto, pedido) {
    if (pedido.tipo !== 'busqueda') {
        const b = bloqueDe(pedido.tipo, yo.yo, { ...yo.memoria, artista: pedido.artista })
            // Todo lo suyo ya ha sonado: se repite antes que decir que no
            ?? bloqueDe(pedido.tipo, yo.yo, { artista: pedido.artista });
        if (b) return completar(yo, b);
        if (!['tranquilo', 'cana', 'descubrir'].includes(pedido.tipo)) return null;
    }
    if (!yo.conNube) return null;
    const resultados = (await buscarEnLaNube(pedido.busqueda ?? texto)).filter((r) => r.duration >= 60 && r.duration <= 600);
    if (!resultados.length) return null;
    // De qué partir: las dos primeras. Y con ellas, los propios resultados: a «rock de los 90» ya responden bien
    const mezclas = await Promise.all(resultados.slice(0, 2).map((r) => mezclaDe(r.id)));
    const b = completarBloque(
        { tipo: 'busqueda', dato: { texto: bonito(texto) }, canciones: [], semillas: [] },
        [resultados.slice(0, 6), ...mezclas],
        { biblioteca: yo.biblioteca, sonadas: yo.memoria.sonadas, nuevas: 'alguna' },
    );
    return b.canciones.length ? b : null;
}

/**
 * Una petición, escrita o de un botón. Devuelve null si se ha podido poner, o
 * la clave de lo que se le dice al usuario (textos-dj.js) si no.
 */
export async function pedirAlDj(texto) {
    const encendido = Boolean(e);
    const yo = e ?? await nuevoDj();
    if (yo.ocupado) return null;
    // La conexión puede haber cambiado desde que se encendió
    yo.conNube = await conectividad();
    const pedido = entenderPeticion(texto, yo.yo);
    if (!pedido) return null;
    if (pedido.tipo === 'soloMias') {
        yo.soloMias = true;
        yo.siguiente = null;
        const bloque = await crearSiguiente(yo);
        if (!bloque) return 'sinMusica';
        if (encendido && e === yo) cambiarA(yo, bloque); else empezarCon(yo, bloque);
        notificar();
        return 'soloMias';
    }
    yo.ocupado = { clave: 'buscando', texto: bonito(texto) };
    if (encendido) notificar();
    let bloque = null;
    try { bloque = await bloqueDePeticion(yo, texto, pedido); } catch (err) { console.warn('[DJ]', err); }
    yo.ocupado = null;
    if (encendido && e !== yo) return null;
    if (!bloque) {
        if (encendido) notificar();
        if (!yo.conNube && ['busqueda', 'descubrir'].includes(pedido.tipo)) return 'sinRed';
        return pedido.tipo === 'busqueda' ? 'nada' : 'pocas';
    }
    yo.siguiente = null;
    if (encendido) cambiarA(yo, bloque); else empezarCon(yo, bloque);
    notificar();
    return null;
}

export function apagarDj() {
    if (!e) return;
    e = null;
    notificar();
}

// Poner otra lista a mano apaga el DJ; su cola, claro, no
document.addEventListener('cola-nueva', () => { if (!poniendo) apagarDj(); });

document.addEventListener('cancion-nueva', (ev) => {
    if (!e) return;
    const id = idDe(ev.detail);
    // Hacia atrás o hacia delante: el estilo de la que suena. Una puesta con «a continuación» no lo cambia
    const i = e.bloques.findLastIndex((b) => b.canciones.some((s) => idDe(s) === id));
    if (i >= 0) e.actual = i;
    notificar();
    // El siguiente estilo se va preparando mientras suena este
    if (e.actual === e.bloques.length - 1) preparar(e);
    seguir(e);
});

document.addEventListener('dj-ajustes', (ev) => {
    if (!e) return;
    e.nuevas = ev.detail.nuevas;
    if (e.nuevas !== 'ninguna') e.soloMias = false;
    e.siguiente = null;
});

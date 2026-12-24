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
import { nombreDe } from '../../core/titles.js';
import { FavoritesModule } from '../favorites/store.js';
import { LibraryModule } from '../library/library.js';
import { suenaDesdeLaNube } from '../nube/modelo.js';
import { CLAVE_CONTADORES } from '../player/listens.js';
import { PlayerModule } from '../player/player.js';
import { ajustesReproduccion } from '../player/settings.js';
import { getPlaylists } from '../playlists/store.js';
import { redMovil } from '../radio/red.js';
import { leerAjustesDj } from './ajustes-dj.js';
import { bloqueDePlan, permitida, vetar } from './atender.js';
import { consejo } from './consejo.js';
import { bloqueDe, completarBloque, conocer, MINIMO_BLOQUE, recordar, siguienteBloque } from './bloques.js';
import { anotar, cerrarAnotacion, preguntar } from './modelo.js';
import { juntar, leerPeticion, mismoNombre, seguirCon } from './peticion.js';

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
    return { activo: Boolean(e), bloque: e?.bloques[e.actual] ?? null, ocupado: e?.ocupado ?? null, consejo: e?.consejo ?? null };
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
    return { biblioteca, contadores: contadores ?? {}, escuchas, yo: null, soloDescargadas: !conNube };
}

/** Cruza lo que se sabe de tu música, sin lo que has dicho que no quieres. */
function repensar(yo) {
    yo.yo = conocer({
        biblioteca: yo.biblioteca.filter((s) => permitida(s, yo.veto)), contadores: yo.contadores, escuchas: yo.escuchas,
        esFavorita: (s) => FavoritesModule.isFavorite(s.videoId), soloDescargadas: yo.soloDescargadas,
    });
    yo.siguiente = null;
    return yo;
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

/** La nube, sin lo que no se quiere oír. */
const nubeDe = (yo) => ({
    buscar: async (texto) => (await buscarEnLaNube(texto)).filter((c) => permitida(c, yo.veto)),
    mezcla: async (id) => (await mezclaDe(id)).filter((c) => permitida(c, yo.veto)),
    estilo: async (texto) => (await estiloEnLaNube(texto)).map((l) => l.filter((c) => permitida(c, yo.veto))),
});

/** Canciones de un estilo, por listas de YouTube: buscarlo a secas da mezclas de una hora. */
async function estiloEnLaNube(texto) {
    try {
        const res = await fetch(`${apiBase()}/api/dj/estilo?q=${encodeURIComponent(texto)}`);
        return res.ok ? (await res.json()).listas ?? [] : [];
    } catch {
        return [];
    }
}

const tope = (promesa, ms, siNo) => Promise.race([promesa, new Promise((ok) => setTimeout(() => ok(siNo), ms))]);

/** Cuántas de las que no tienes: lo elegido en Ajustes, y ninguna sin red o con «Solo las mías». */
const nuevasAhora = (yo) => (yo.soloMias || !yo.conNube ? 'ninguna' : yo.nuevas);

async function completar(yo, bloque) {
    if (!bloque.semillas?.length || nuevasAhora(yo) === 'ninguna') return bloque;
    const mezclas = await Promise.all(bloque.semillas.map(nubeDe(yo).mezcla));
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
    // La canción que se ha pedido va la primera, haya sonado o no
    if (bloque.enOrden) return bloque;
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
    return repensar({
        ...(await conocerTuMusica(conNube)), veto: null, anterior: null, deNube: new Set(), consejo: null, conNube, nuevas, soloMias: false, turno: 0, actual: 0, bloques: [],
        memoria: { sonadas: new Set(), artistasPuestos: new Set() }, siguiente: null, encolando: false, ocupado: null,
    });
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
    cerrarAnotacion('otro_estilo');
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

/** ¿La petición es solo «lo mío» o «lo descargado»? Entonces vale para todo lo que venga. */
const esModo = (p) => p.accion === 'poner' && ['mias', 'descargadas'].includes(p.fuente) && !p.lista && !p.estilo && !p.cancion && !p.artistas.length && p.energia === 'igual';
/** ¿Solo «mis favoritas»? Es uno de los estilos de siempre. */
const soloFavoritas = (p) => p.fuente === 'favoritas' && !p.lista && !p.estilo && !p.cancion && !p.artistas.length && p.energia === 'igual';

/** Pedir a alguien que se había quitado lo devuelve. */
function perdonar(yo, plan) {
    const pedidos = [...plan.artistas, plan.estilo].filter(Boolean);
    if (!yo.veto || !pedidos.length) return;
    const sigue = (v) => !pedidos.some((p) => mismoNombre(p, v));
    yo.veto = { artistas: new Set([...yo.veto.artistas].filter(sigue)), palabras: yo.veto.palabras.filter(sigue) };
    repensar(yo);
}

/** Lo que se ha entendido, en marcha. Devuelve el bloque, o { clave } con lo que se le dice al usuario. */
async function cumplir(yo, plan, listas) {
    if (plan.accion === 'no_musical') return { clave: 'noMusical' };
    perdonar(yo, plan);
    if (plan.evitar.length) {
        yo.veto = await vetar(plan.evitar, yo, { buscar: buscarEnLaNube, mezcla: mezclaDe, estilo: estiloEnLaNube });
        repensar(yo);
    }
    if (plan.nuevas) yo.soloMias = false;
    if (esModo(plan)) {
        yo.soloMias = true;
        if (plan.fuente === 'descargadas') yo.soloDescargadas = true;
        repensar(yo);
        const bloque = await crearSiguiente(yo);
        return bloque ? { bloque, clave: 'soloMias' } : { clave: 'sinMusica' };
    }
    if (plan.accion === 'cambiar_estilo') {
        // Si la nube tarda, uno de lo tuyo
        const bloque = await tope(crearSiguiente(yo), ESPERA_MS, null) ?? elegirSiguiente({ ...yo, soloMias: true });
        return bloque ? { bloque } : { clave: 'sinMusica' };
    }
    if (soloFavoritas(plan)) {
        const bloque = bloqueDe('favoritas', yo.yo, yo.memoria) ?? bloqueDe('favoritas', yo.yo);
        return bloque ? { bloque } : { clave: 'pocas' };
    }
    const bloque = await bloqueDePlan(plan, yo, { listas, nube: nubeDe(yo), suena: PlayerModule.cancionActual() });
    if (bloque?.canciones.length) return { bloque: await completar(yo, bloque) };
    const pideNube = plan.estilo || plan.cancion || plan.artistas.length || plan.nuevas;
    if (!yo.conNube && pideNube) return { clave: 'sinRed' };
    return { clave: plan.fuente === 'cualquiera' && !plan.lista && pideNube && !plan.nuevas ? 'nada' : 'pocas' };
}

const RESULTADO = { nada: 'nada', pocas: 'pocas', sinRed: 'sin_red', sinMusica: 'pocas', noMusical: 'no_musical' };

/**
 * Una petición: escrita, hablada o de un botón (`origen`: 'texto', 'voz' o
 * 'boton'). Devuelve null si se ha podido poner, o la clave de lo que se le dice
 * al usuario (textos-dj.js) si no. Las de los botones no se anotan: siempre son
 * las mismas.
 */
export async function pedirAlDj(texto, { origen = 'texto' } = {}) {
    const encendido = Boolean(e);
    const yo = e ?? await nuevoDj();
    if (yo.ocupado) return null;
    if (!leerPeticion(texto)) return null;
    yo.ocupado = { clave: 'pensando', texto: bonito(texto) };
    if (encendido) notificar();
    let hecho = { clave: 'nada' };
    try {
        // La conexión puede haber cambiado desde que se encendió
        const [conNube, listas] = await Promise.all([conectividad(), getPlaylists()]);
        yo.conNube = conNube;
        const leida = leerPeticion(texto, { artistas: yo.yo.artistas.map((a) => a.nombre), canciones: yo.yo.canciones.map((s) => nombreDe(s).titulo), listas: listas.map((l) => l.name) });
        const ficha = leida.resto && conNube ? await preguntar(leida) : null;
        const entendido = juntar(leida, ficha);
        const plan = leida.sigue ? seguirCon(yo.anterior, entendido) : entendido;
        hecho = await cumplir(yo, plan, listas);
        if (hecho.bloque && plan.accion === 'poner') yo.anterior = plan;
        if (origen !== 'boton') anotar({ texto, origen, plan, via: !leida.resto ? 'reglas' : ficha ? 'modelo' : 'sin_modelo', resultado: hecho.bloque ? 'puesto' : RESULTADO[hecho.clave] });
    } catch (err) {
        console.warn('[DJ]', err);
    }
    yo.ocupado = null;
    if (encendido && e !== yo) return null;
    if (hecho.bloque) {
        yo.siguiente = null;
        if (encendido) cambiarA(yo, hecho.bloque); else empezarCon(yo, hecho.bloque);
    }
    if (e) notificar();
    return hecho.clave ?? null;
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
    e.consejo = null;
    if (suenaDesdeLaNube(ev.detail) && !e.deNube.has(id)) {
        e.deNube.add(id);
        e.consejo = consejo(e.deNube.size, { laTienes: e.biblioteca.some((s) => s.videoId === id) });
    }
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

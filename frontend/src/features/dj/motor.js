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
 * - Lo que ya está en la cola no cambia: lo nuevo entra detrás. Solo la vacía un
 *   cambio de estilo, también el que piden tres «siguiente» seguidos (orden.js).
 * - Sin conexión, o con datos y «solo con Wi-Fi», pone solo lo descargado.
 */

import { apiBase } from '../../config/env.js';
import { StorageModule } from '../../core/storage.js';
import { nombreDe } from '../../core/titles.js';
import { FavoritesModule } from '../favorites/store.js';
import { LibraryModule } from '../library/library.js';
import { cupo } from '../nube/limite.js';
import { suenaDesdeLaNube } from '../nube/modelo.js';
import { conectarDj, esperandoNube } from '../player/dj-puente.js';
import { CLAVE_CONTADORES } from '../player/listens.js';
import { PlayerModule } from '../player/player.js';
import { ajustesReproduccion } from '../player/settings.js';
import { getPlaylists } from '../playlists/store.js';
import { redMovil } from '../radio/red.js';
import { leerAjustesDj } from './ajustes-dj.js';
import { aspectoDe } from './aspecto.js';
import { bloqueDePlan, permitida, vetar } from './atender.js';
import { consejo } from './consejo.js';
import { bloqueDe, completarBloque, conocer, MINIMO_BLOQUE, recordar, siguienteBloque, tramoDelDia } from './bloques.js';
import { cargarDichos } from './dichos.js';
import { anotar, cerrarAnotacion, preguntar } from './modelo.js';
import { adelantar, nuevaRacha } from './orden.js';
import { juntar, leerPeticion, mismoNombre, seguirCon } from './peticion.js';
import { claveArtista } from '../radio/pick.js';
import { textoDj } from './textos-dj.js';

/** Con estas o menos por delante, entra el siguiente estilo en la cola. */
const QUEDAN_POCAS = 2;
/** Lo que se espera a la nube antes de seguir con lo tuyo. */
const ESPERA_MS = 4_000;
const ESPERA_DICHOS_MS = 1_000;
/** Para el primer estilo se espera más: ya suena algo. */
const ESPERA_PRIMERO_MS = 10_000;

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
    return {
        activo: Boolean(e), bloque: e?.bloques[e.actual] ?? null, proximo: e?.bloques[e.actual + 1] ?? null,
        ocupado: e?.ocupado ?? null, consejo: e?.consejo ?? null, esperando: Boolean(e) && esperandoNube(),
    };
}

async function conectividad() {
    if (navigator.onLine === false || !(await cupo()).quedan) return false;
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
    if (queue.length - 1 - currentIndex > QUEDAN_POCAS || yo.encolando || yo.ampliando || yo.actual < yo.bloques.length - 1) return;
    yo.encolando = true;
    const preparado = await preparar(yo);
    yo.encolando = false;
    if (e !== yo || !preparado || yo.actual < yo.bloques.length - 1) return;
    yo.siguiente = null;
    const bloque = repasar(yo, preparado);
    apuntar(yo, bloque);
    PlayerModule.alargarCola(bloque.canciones);
    notificar();
}

/** Pasa ya a este estilo: lo que quedaba del anterior se cae de la cola. */
function cambiarA(yo, bloque) {
    yo.bloques.length = yo.actual + 1;
    const listo = repasar(yo, bloque);
    apuntar(yo, listo);
    // Desde ya: una de la nube tarda en empezar, y se vería con el estilo de antes
    yo.actual = yo.bloques.length - 1;
    PlayerModule.alargarCola(listo.canciones, { sustituir: true });
    PlayerModule.next('dj');
}

function empezarCon(yo, bloque) {
    e = yo;
    conectarDj({ salto, adelantar: (cola, i) => adelantar(cola, i, (a, b) => bloqueDeLaCancion(yo, a) === bloqueDeLaCancion(yo, b)), sorpresa: () => textoDj('sorpresa'), marca: (song) => marcaDe(yo, song) });
    yo.bloques = [];
    yo.actual = 0;
    apuntar(yo, { ...repasar(yo, bloque), saludo: tramoDelDia(new Date()) });
    // Por orden: con el aleatorio puesto, un estilo se mezclaría con el siguiente
    if (PlayerModule.isShuffled()) PlayerModule.toggleShuffle();
    const cola = [...yo.bloques[0].canciones];
    poniendo = true;
    try { PlayerModule.play(cola[0], cola, 0); } finally { poniendo = false; }
    notificar();
}

/** La marca del DJ en el reproductor: los colores del estilo, o null si la canción no la ha puesto él. */
function marcaDe(yo, song) {
    const bloque = bloqueDeLaCancion(yo, song);
    return bloque ? { colores: aspectoDe(bloque).colores } : null;
}

const bloqueDeLaCancion = (yo, song) => yo.bloques.findLast((b) => b.canciones.some((s) => idDe(s) === idDe(song)));

/** ¿A este estilo le faltan las que se le parecen, que llegan de la nube? */
const leFaltan = (yo, bloque) => Boolean(bloque.semillas?.length) && nuevasAhora(yo) !== 'ninguna';

/**
 * El primer estilo empieza con las tuyas que lleva seguro; el resto entra detrás
 * en cuanto se sabe cuál es. Lo que ya estaba en la cola no se toca.
 */
async function ampliar(yo, entero) {
    const bloque = yo.bloques[0];
    const cerrar = (lleno) => {
        if (yo.ampliando !== cerrar) return;
        yo.ampliando = null;
        if (e !== yo || yo.actual > 0) return;
        const enCola = new Set(PlayerModule.getQueueState().queue.map(idDe));
        const mas = lleno.canciones.filter((s) => !enCola.has(idDe(s)));
        bloque.canciones.push(...mas);
        bloque.porLlegar = false;
        yo.memoria = recordar(yo.memoria, bloque, yo.yo.canciones.length);
        PlayerModule.alargarCola(mas);
        notificar();
        seguir(yo);
    };
    yo.ampliando = cerrar;
    yo.entero = entero;
    cerrar(await tope(completar(yo, entero).catch(() => entero), ESPERA_PRIMERO_MS, entero));
}

async function nuevoDj() {
    const [conNube, { nuevas }] = await Promise.all([conectividad(), leerAjustesDj(), tope(cargarDichos(), ESPERA_DICHOS_MS)]);
    return repensar({
        ...(await conocerTuMusica(conNube)), veto: null, anterior: null, deNube: new Set(), consejo: null, conNube, nuevas, soloMias: false, turno: 0, actual: 0, bloques: [],
        memoria: { sonadas: new Set(), artistasPuestos: new Set() }, siguiente: null, encolando: false, ampliando: null, ocupado: null, racha: nuevaRacha(),
    });
}

/** Enciende el DJ. Devuelve false si no hay música con la que empezar. */
export async function ponerDj() {
    const yo = await nuevoDj();
    const bloque = elegirSiguiente(yo);
    if (!bloque) return false;
    if (!leFaltan(yo, bloque)) { empezarCon(yo, bloque); return true; }
    // Delante, una descargada: suena al momento
    const ya = bloque.canciones.find((s) => !s.nube);
    const entero = { ...bloque, canciones: ya ? [ya, ...bloque.canciones.filter((s) => s !== ya)] : bloque.canciones };
    empezarCon(yo, { ...entero, canciones: entero.canciones.slice(0, bloque.suyas), porLlegar: true });
    ampliar(yo, entero).catch((err) => console.warn('[DJ]', err));
    return true;
}

/**
 * «Otro estilo»: el que ya estaba preparado o, si la nube tarda, uno de lo tuyo.
 * `porSaltos`: lo piden varios «siguiente» seguidos. Entonces se tira también lo
 * que ya estaba en la cola, y los artistas saltados no vuelven en un rato.
 */
export async function otroEstilo({ porSaltos = false } = {}) {
    const yo = e;
    if (!yo || yo.ocupado) return;
    cerrarAnotacion('otro_estilo');
    const encolado = yo.bloques[yo.actual + 1];
    if (encolado && !porSaltos) { encolado.porBoton = true; cambiarA(yo, encolado); return; }
    yo.ocupado = { clave: 'cambio' };
    notificar();
    let bloque = await tope(preparar(yo), ESPERA_MS, null);
    if (e !== yo) return;
    if (bloque) yo.siguiente = null;
    else bloque = elegirSiguiente({ ...yo, soloMias: true, turno: yo.turno });
    yo.ocupado = null;
    if (bloque) cambiarA(yo, { ...bloque, porSaltos, porBoton: !porSaltos });
    notificar();
}

/** Se ha pulsado «siguiente» (aquí, en el volante o en los auriculares). True si el DJ se encarga: cambia de estilo. */
function salto() {
    if (!e) return false;
    if (e.ocupado) return e.ocupado.clave === 'cambio';
    const { queue, currentIndex } = PlayerModule.getQueueState();
    const saltada = queue[currentIndex];
    if (saltada) e.memoria.artistasPuestos.add(claveArtista(saltada));
    const porSaltos = e.racha(Date.now());
    if (!porSaltos) {
        if (currentIndex < queue.length - 1) return false;
        // La última de la cola: lo que falte de este estilo y, si no queda nada, otro
        if (e.ampliando) e.ampliando(e.entero);
        if (currentIndex < PlayerModule.getQueueState().queue.length - 1) return false;
    }
    otroEstilo({ porSaltos });
    return true;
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
        // Se había quedado sin canciones de la nube y ya vuelve a tener: ha descargado, o es otro día
        if (conNube && yo.sinCupo) { yo.sinCupo = yo.soloDescargadas = false; repensar(yo); }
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

/** Los artistas que más pones, cada uno con una canción suya: para empezar por ellos (portada.js). */
export async function artistasDelDj(cuantos) {
    const { yo } = e ?? repensar({ ...(await conocerTuMusica(true)), veto: null });
    return yo.artistas.slice(0, cuantos).map((a) => ({ nombre: a.nombre, cancion: a.canciones.find((s) => s.thumbnail || s.portada) ?? a.canciones[0] }));
}

export function apagarDj() {
    if (!e) return;
    e = null;
    conectarDj(null);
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
        const clave = consejo(e.deNube.size, { laTienes: e.biblioteca.some((s) => s.videoId === id) });
        e.consejo = clave && { clave };
    }
    // Se acaba la cola y lo que faltaba no ha llegado: se sigue con lo tuyo
    const { queue, currentIndex } = PlayerModule.getQueueState();
    if (e.ampliando && currentIndex > 0 && currentIndex >= queue.length - 1) e.ampliando(e.entero);
    notificar();
    // El siguiente estilo se va preparando mientras suena este
    if (e.actual === e.bloques.length - 1) preparar(e);
    seguir(e);
});

// La última de hoy desde la nube: lo que quede por delante, solo de lo descargado (plan 36)
document.addEventListener('nube-limite', () => {
    const yo = e;
    if (!yo || yo.sinCupo) return;
    Object.assign(yo, { sinCupo: true, conNube: false, soloDescargadas: true });
    repensar(yo);
    const { queue, currentIndex } = PlayerModule.getQueueState();
    PlayerModule.alargarCola(queue.slice(currentIndex + 1).filter((s) => !suenaDesdeLaNube(s)), { sustituir: true });
    yo.bloques.length = yo.actual + 1;
    seguir(yo);
});

document.addEventListener('idioma-cambiado', () => { if (e) cargarDichos().then(notificar); });
document.addEventListener('nube-esperando', () => { if (e) notificar(); });

document.addEventListener('dj-ajustes', (ev) => {
    if (!e) return;
    e.nuevas = ev.detail.nuevas;
    if (e.nuevas !== 'ninguna') e.soloMias = false;
    e.siguiente = null;
});

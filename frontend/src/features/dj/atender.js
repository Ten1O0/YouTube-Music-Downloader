/**
 * De un plan (peticion.js) a un bloque de canciones (plan 32, fase 2): qué se
 * busca en lo tuyo, qué en la nube y en qué orden. Es lo que el DJ «sabe
 * hacer»; el modelo solo ha dicho qué se pedía.
 *
 * - Una lista, tus favoritas, las descargadas o lo tuyo: de ahí. Si además hay
 *   un estilo, se quedan las de los artistas que la nube da para ese estilo (la
 *   app no guarda géneros).
 * - Una canción: esa, tuya o de la nube, y detrás las que se le parecen.
 * - Artistas: los suyos que tengas y lo que se les parece.
 * - Un estilo: la nube lo busca, y las tuyas que encajan van delante.
 *
 * La red llega por parámetro (`nube`), para probarlo sin ella.
 */

import { nombreDe, normalizarArtista } from '../../core/titles.js';
import { artistasDe, claveArtista, elegir } from '../radio/pick.js';
import { barajarCon, bloqueDe, completarBloque, conEnergia, deLaNube, MINIMO_BLOQUE, POR_BLOQUE, surtido } from './bloques.js';
import { llano, mismoNombre } from './peticion.js';

const DURA = (r) => !r.duration || (r.duration >= 60 && r.duration <= 600);
const ENERGIA = { alta: 'con energía', baja: 'tranquilo' };

const clave = (nombre) => normalizarArtista(nombre);
const deAlguno = (s, claves) => artistasDe(s).some((a) => claves.has(a));

/** Busca y lee las mezclas de lo primero que sale. */
async function explorar(nube, consulta, mezclas = 2) {
    const resultados = (await nube.buscar(consulta)).filter(DURA);
    const mezcladas = await Promise.all(resultados.slice(0, mezclas).map((r) => nube.mezcla(r.id)));
    return { resultados, mezclas: mezcladas };
}

/** Canciones de un estilo, en varias listas. Si no hay listas de eso, lo que dé la búsqueda. */
async function cancionesDe(nube, estilo) {
    const listas = await nube.estilo(estilo);
    if (listas.some((l) => l.length)) return listas;
    const { resultados, mezclas } = await explorar(nube, estilo);
    return resultados.length ? [resultados.slice(0, 6), ...mezclas] : [];
}

/**
 * Lo que no se quiere oír, para toda la sesión: los artistas y las palabras del
 * título. «Reguetón» no es nadie: se vetan los que la nube da para eso.
 */
export async function vetar(evitar, yo, nube) {
    const veto = { artistas: new Set(yo.veto?.artistas), palabras: [...(yo.veto?.palabras ?? [])] };
    await Promise.all(evitar.map(async (que) => {
        veto.palabras.push(llano(que));
        const tuyo = yo.yo.artistas.find((a) => mismoNombre(a.nombre, que));
        if (tuyo) { veto.artistas.add(tuyo.clave); return; }
        veto.artistas.add(clave(que));
        if (!yo.conNube) return;
        const [resultados, listas] = await Promise.all([nube.buscar(que), nube.estilo(que)]);
        if (resultados.some((r) => mismoNombre(claveArtista(r), que))) return;
        for (const c of listas.flat()) veto.artistas.add(claveArtista(c));
    }));
    return veto;
}

/** ¿Se puede poner esta, con lo vetado? Pura. */
export function permitida(s, veto) {
    if (!veto) return true;
    const titulo = ` ${llano(s.title)} `;
    return !deAlguno(s, veto.artistas) && !veto.palabras.some((p) => p && titulo.includes(` ${p} `));
}

/** De dónde se elige: la lista, tus favoritas, lo descargado o todo lo tuyo. Pura. */
export function deDonde(plan, yo, listas) {
    if (plan.lista) {
        const lista = listas.find((l) => l.name === plan.lista);
        const tuyas = new Map(yo.biblioteca.map((s) => [s.videoId || s.src, s]));
        return (lista?.songs ?? []).map((s) => tuyas.get(s.videoId || s.src) ?? s)
            .filter((s) => s?.src && !s.unavailable && (yo.conNube || !s.nube) && permitida(s, yo.veto));
    }
    if (plan.fuente === 'favoritas') return yo.yo.canciones.filter(yo.yo.esFavorita);
    if (plan.fuente === 'descargadas') return yo.yo.canciones.filter((s) => !s.nube);
    return yo.yo.canciones;
}

/** Hasta cinco, primero las que no han sonado; si no llegan, se repite antes que decir que no. */
function escoger(canciones, yo, porArtista = 2) {
    const n = { n: POR_BLOQUE, porArtista };
    const frescas = surtido(barajarCon(canciones), { ...n, sonadas: yo.memoria.sonadas });
    if (frescas.length >= Math.min(MINIMO_BLOQUE, canciones.length)) return frescas;
    return surtido(barajarCon(canciones), { ...n, sonadas: new Set() });
}

/** Las `n` primeras, con una descargada delante si la hay: suena mientras las demás se preparan. */
function conUnaYa(elegidas, todas, n) {
    const van = elegidas.slice(0, n);
    const ya = van.find((s) => !s.nube) ?? todas.find((s) => !s.nube);
    return ya ? [ya, ...van.filter((s) => s !== ya)].slice(0, n) : van;
}

/** «Techno de mi lista», «mis favoritas para bailar». */
async function deLoTuyo(plan, yo, listas, nube) {
    let canciones = deDonde(plan, yo, listas);
    const dato = { lista: plan.lista, fuente: plan.lista ? 'lista' : plan.fuente, texto: plan.estilo, n: canciones.length };
    let encaja = true;
    if (plan.cancion) {
        const esa = canciones.find((s) => mismoNombre(nombreDe(s).titulo, plan.cancion));
        if (esa) return { tipo: 'cancion', dato: { cancion: nombreDe(esa).titulo, artista: nombreDe(esa).artista }, canciones: [esa, ...escoger(canciones.filter((s) => s !== esa), yo).slice(0, POR_BLOQUE - 1)], enOrden: true };
    }
    if (plan.artistas.length) canciones = canciones.filter((s) => artistasDe(s).some((a) => plan.artistas.some((q) => mismoNombre(a, q))));
    else if (plan.estilo) {
        const listas = yo.conNube ? await cancionesDe(nube, plan.estilo) : [];
        const suyos = new Set(listas.flat().map(claveArtista).filter(Boolean));
        let delEstilo = canciones.filter((s) => deAlguno(s, suyos));
        // Pocas: se mira también a quién se parecen los de esas listas
        if (listas.length && delEstilo.length < MINIMO_BLOQUE) {
            const semillas = [...delEstilo.map((s) => s.videoId), ...listas.map((l) => l[0]?.id), ...listas.map((l) => l[1]?.id)].filter(Boolean).slice(0, 5);
            for (const m of await Promise.all(semillas.map(nube.mezcla))) for (const c of m) suyos.add(claveArtista(c));
            delEstilo = canciones.filter((s) => deAlguno(s, suyos));
        }
        encaja = delEstilo.length > 0;
        if (encaja) canciones = delEstilo;
    }
    if (!canciones.length) return null;
    // De pocos artistas, más de cada uno: mejor eso que un estilo de dos canciones
    const pocos = new Set(canciones.map(claveArtista)).size < MINIMO_BLOQUE;
    const van = escoger(conEnergia(canciones, plan.energia), yo, pocos ? POR_BLOQUE : 2);
    return { tipo: encaja && plan.estilo ? 'tuyasDe' : plan.estilo ? 'tuyasSin' : 'tuyas', dato, canciones: van };
}

const DERIVADA = /\b(?:remix|cover|karaoke|lyrics?|letra|tiktok|tik tok|slowed|sped up|nightcore|instrumental|tutorial|reaction|1 hour|8d)\b/;

/** Una canción concreta y, detrás, lo que se le parece. */
async function unaCancion(plan, yo, nube) {
    const deQuien = plan.artistas.join(' ');
    const mia = yo.yo.canciones.find((s) => mismoNombre(nombreDe(s).titulo, plan.cancion)
        && (!deQuien || plan.artistas.some((a) => mismoNombre(nombreDe(s).artista, a))));
    let primera = mia;
    if (!mia && yo.conNube) {
        // Con todo lo dicho, sin lo primero (un nombre mal oído la despista) y el título solo
        const consultas = [...new Set([`${plan.cancion} ${deQuien}`, `${plan.artistas.slice(1).join(' ')} ${plan.cancion}`, plan.cancion].map((c) => c.trim()))];
        const resultados = await Promise.all(consultas.map(async (c) => (await nube.buscar(c)).filter(DURA)));
        // La primera que la lleva en el título; si se oyó mal, la primera a secas
        const t = llano(plan.cancion);
        const laLleva = (x) => llano(x.title).includes(t);
        // Antes la canción que un remix, una versión o un vídeo con la letra, salvo que se pida eso
        const buena = (x) => laLleva(x) && !DERIVADA.test(llano(x.title).replace(t, ''));
        const primeraQue = (vale) => resultados.map((rs) => rs.find(vale)).find(Boolean);
        const r = (DERIVADA.test(llano(`${plan.cancion} ${plan.estilo}`)) ? null : primeraQue(buena)) ?? primeraQue(laLleva) ?? resultados.flat()[0];
        [primera] = r ? completarBloque({ canciones: [], enOrden: true }, [[r]], { biblioteca: yo.biblioteca }).canciones : [];
    }
    if (!primera) return null;
    const { titulo, artista } = nombreDe(primera);
    return parecidasA(primera, { tipo: 'cancion', dato: { cancion: titulo, artista }, canciones: [primera], suyas: 1, enOrden: true }, yo, nube);
}

async function parecidasA(cancion, bloque, yo, nube) {
    const mezcla = yo.conNube && !yo.soloMias && cancion.videoId ? await nube.mezcla(cancion.videoId) : [];
    if (mezcla.length) return completarBloque(bloque, [mezcla], { biblioteca: yo.biblioteca, sonadas: yo.memoria.sonadas });
    const suyo = claveArtista(cancion);
    const mias = escoger(yo.yo.canciones.filter((s) => s !== cancion && s.videoId !== cancion.videoId && claveArtista(s) === suyo), yo, POR_BLOQUE);
    return { ...bloque, canciones: [...bloque.canciones, ...mias].slice(0, POR_BLOQUE) };
}

/** «Más como esta»: lo que se parece a la que suena, sin volver a ponerla. */
async function comoEsta(suena, yo, nube) {
    if (!suena) return null;
    const { titulo, artista } = nombreDe(suena);
    const b = await parecidasA(suena, { tipo: 'comoEsta', dato: { cancion: titulo, artista }, canciones: [] }, yo, nube);
    return { ...b, canciones: b.canciones.filter((s) => s.videoId !== suena.videoId) };
}

/** Varios artistas, o uno que no tienes: un par de cada uno, tuyas si las hay, y lo que se les parece. */
async function deArtistas(plan, yo, nube) {
    const cuantas = plan.artistas.length > 1 ? 2 : 3;
    const tuyasDe = (q) => {
        const suyas = conEnergia(yo.yo.canciones.filter((s) => artistasDe(s).some((a) => mismoNombre(a, q))), plan.energia);
        return conUnaYa(escoger(suyas, yo), suyas, cuantas);
    };
    const cada = await Promise.all(plan.artistas.map(async (q) => {
        const tuyas = tuyasDe(q);
        if (!yo.conNube) return { canciones: tuyas, mezclas: [] };
        const { resultados, mezclas } = await explorar(nube, `${q} ${plan.estilo}`.trim(), 1);
        if (tuyas.length) return { canciones: tuyas, mezclas };
        const suyas = resultados.filter((r) => artistasDe(r).some((a) => mismoNombre(a, q)));
        return { canciones: elegir(suyas.length ? suyas : resultados, { biblioteca: yo.biblioteca, sonadas: yo.memoria.sonadas, n: cuantas, porArtista: cuantas }).map(deLaNube), mezclas };
    }));
    // Por turnos: uno de cada uno y vuelta a empezar
    const canciones = Array.from({ length: cuantas }, (_, i) => cada.map((c) => c.canciones[i])).flat().filter(Boolean).slice(0, POR_BLOQUE);
    if (!canciones.length) return null;
    const i = canciones.findIndex((s) => !s.nube);
    if (i > 0) canciones.unshift(...canciones.splice(i, 1));
    const texto = plan.artistas.length > 1 ? `${plan.artistas.slice(0, -1).join(', ')} + ${plan.artistas.at(-1)}` : plan.artistas[0];
    const bloque = { tipo: 'busqueda', dato: { texto }, canciones, suyas: canciones.length };
    return completarBloque(bloque, cada.flatMap((c) => c.mezclas), { biblioteca: yo.biblioteca, sonadas: yo.memoria.sonadas });
}

/** Un estilo, una época, un momento: lo que dé la nube, con las tuyas que encajen delante. */
async function deEstilo(plan, yo, nube) {
    if (!yo.conNube) return null;
    // «Tranquilo» ayuda a buscar, salvo que ya se haya dicho con otras palabras
    const consulta = plan.energia !== 'igual' && llano(plan.estilo).split(' ').length < 3 ? `${plan.estilo} ${ENERGIA[plan.energia]}` : plan.estilo;
    const listas = await cancionesDe(nube, consulta);
    if (!listas.length) return null;
    const suyos = new Set(listas.flat().map(claveArtista).filter(Boolean));
    const encajan = conEnergia(yo.yo.canciones.filter((s) => deAlguno(s, suyos)), plan.energia);
    const tuyas = conUnaYa(escoger(encajan, yo), encajan, 2);
    const b = completarBloque(
        { tipo: 'busqueda', dato: { texto: plan.estilo }, canciones: tuyas, suyas: 2 },
        // Barajadas: la misma petición no da siempre las mismas
        listas.map((l) => barajarCon(l)), { biblioteca: yo.biblioteca, sonadas: yo.memoria.sonadas },
    );
    return b.canciones.length ? b : null;
}

/**
 * El bloque de un plan, o null si no hay con qué. `yo` es el DJ (motor.js);
 * `nube`, { buscar(texto), mezcla(id) }; `suena`, la canción de ahora. Lo de la
 * nube ya viene en el bloque: no hay que completarlo después.
 */
export async function bloqueDePlan(plan, yo, { listas = [], nube, suena = null }) {
    if (plan.accion === 'mas_como_esta') return comoEsta(suena, yo, nube);
    if (plan.lista || plan.fuente !== 'cualquiera') return deLoTuyo(plan, yo, listas, nube);
    if (plan.cancion) return unaCancion(plan, yo, nube);
    const uno = plan.artistas.length === 1 && yo.yo.artistas.find((a) => mismoNombre(a.nombre, plan.artistas[0]));
    if (uno && !plan.estilo && plan.energia === 'igual') return bloqueDe('artista', yo.yo, { ...yo.memoria, artista: uno.clave }) ?? bloqueDe('artista', yo.yo, { artista: uno.clave });
    if (plan.artistas.length) return deArtistas(plan, yo, nube);
    if (plan.estilo) return deEstilo(plan, yo, nube);
    const tipo = plan.nuevas ? 'descubrir' : plan.olvidadas ? 'olvidadas' : { alta: 'cana', baja: 'tranquilo' }[plan.energia];
    if (!tipo) return null;
    return bloqueDe(tipo, yo.yo, yo.memoria) ?? bloqueDe(tipo, yo.yo)
        ?? (['cana', 'tranquilo'].includes(tipo) ? deEstilo({ ...plan, estilo: tipo === 'cana' ? 'música con energía' : 'música tranquila', energia: 'igual' }, yo, nube) : null);
}

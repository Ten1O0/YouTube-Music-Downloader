/**
 * El DJ (plan 32): qué pone y cuándo cambia de estilo.
 *
 * Funciones puras, sin DOM ni red. Un bloque son 4 o 5 canciones con algo en
 * común y un nombre honesto: en la app no hay géneros, así que un «estilo» es
 * un artista y lo que se le parece, una hora del día, lo que hace tiempo que
 * no suena, lo que más suave o más fuerte suena…
 *
 *     { tipo, dato, canciones, semillas }
 *
 * `dato` es lo que se cuenta del bloque con números de verdad (un artista,
 * unas veces, unos días). `semillas` son los videoId con los que la nube
 * completa el bloque con canciones que no tienes (radio, GET /api/radio).
 */

import { normalizarArtista } from '../../core/titles.js';
import { claveEscucha } from '../player/listens.js';
import { claveArtista, elegir, juntarMezclas } from '../radio/pick.js';

const DIA = 24 * 60 * 60 * 1000;
/** Canciones por bloque: las justas para notar el estilo sin cansar. */
export const POR_BLOQUE = 5;
/** Con menos, no hay bloque: sería una canción suelta con un título. */
export const MINIMO_BLOQUE = 3;
/** «Hace tiempo»: sin sonar en estos días. */
export const DIAS_OLVIDO = 45;
/** Lo que ha sonado en el DJ no vuelve hasta que pasen tantas (con poca música, la mitad de la que haya). */
const MEMORIA = 60;

/** El turno de estilos. Los de artista se repiten, cada vez con otro. */
export const TURNO = ['artista', 'hora', 'artista', 'olvidadas', 'descubrir', 'favoritas', 'artista', 'fijas', 'estreno'];

/** El tramo del día de una fecha: el nombre del bloque y las horas que cuentan. Pura. */
export function tramoDelDia(fecha) {
    const h = fecha.getHours();
    if (h >= 6 && h < 13) return 'manana';
    if (h >= 13 && h < 20) return 'tarde';
    return h >= 20 || h < 1 ? 'noche' : 'madrugada';
}

/** Baraja una copia. */
export function barajarCon(xs, azar = Math.random) {
    const v = [...xs];
    for (let i = v.length - 1; i > 0; i--) {
        const j = Math.floor(azar() * (i + 1));
        [v[i], v[j]] = [v[j], v[i]];
    }
    return v;
}

const idDe = (s) => s?.videoId || s?.src;

/**
 * Lo que el DJ sabe de tu música, ya cruzado: se calcula una vez al empezar.
 * `escuchas` son las filas del registro ({ clave, t }); los contadores, los de
 * las listas automáticas.
 */
export function conocer({ biblioteca = [], contadores = {}, escuchas = [], esFavorita = () => false, ahora = Date.now(), soloDescargadas = false } = {}) {
    const canciones = (biblioteca ?? []).filter((s) => s?.src && !s.unavailable && !(soloDescargadas && s.nube));
    const veces = (s) => contadores?.[claveEscucha(s)]?.n ?? 0;
    const ultima = (s) => Date.parse(contadores?.[claveEscucha(s)]?.ultima ?? '') || 0;
    const porClave = new Map(canciones.map((s) => [claveEscucha(s), s]));

    // Artistas: lo reciente pesa más que lo de siempre
    const artistas = new Map();
    for (const s of canciones) {
        const clave = claveArtista(s);
        if (!clave) continue;
        const a = artistas.get(clave) ?? { clave, nombre: s.artist || s.channel || '', canciones: [], puntos: 0, semana: 0 };
        a.canciones.push(s);
        a.puntos += Math.min(10, veces(s)) * 0.5 + 0.2;
        artistas.set(clave, a);
    }
    for (const e of escuchas ?? []) {
        const s = porClave.get(e?.clave);
        const a = s && artistas.get(claveArtista(s));
        if (!a) continue;
        const dias = (ahora - e.t) / DIA;
        if (dias <= 7) a.semana++;
        a.puntos += dias <= 7 ? 3 : dias <= 30 ? 1.5 : 0.2;
    }
    return {
        canciones, veces, ultima, porClave, ahora, escuchas: escuchas ?? [], esFavorita,
        artistas: [...artistas.values()].sort((x, y) => y.puntos - x.puntos),
    };
}

/** Las que no han sonado hace nada en el DJ, sin repetir artista dos veces seguidas. */
function surtido(canciones, { sonadas, n = POR_BLOQUE, porArtista = 2 }) {
    const cuenta = new Map();
    const libres = canciones.filter((s) => !sonadas.has(idDe(s)));
    const elegidas = [];
    while (elegidas.length < n && libres.length) {
        const anterior = claveArtista(elegidas.at(-1));
        const cabe = (s) => (cuenta.get(claveArtista(s)) ?? 0) < porArtista;
        let i = libres.findIndex((s) => cabe(s) && claveArtista(s) !== anterior);
        if (i < 0) i = libres.findIndex(cabe);
        if (i < 0) break;
        const [s] = libres.splice(i, 1);
        cuenta.set(claveArtista(s), (cuenta.get(claveArtista(s)) ?? 0) + 1);
        elegidas.push(s);
    }
    return elegidas;
}

const semillasDeCanciones = (canciones) => canciones.map((s) => s.videoId).filter(Boolean).slice(0, 2);

const FABRICA = {
    /** Un artista tuyo y, si la nube ayuda, lo que se le parece. */
    artista(yo, { sonadas, artistasPuestos, azar, artista }) {
        const quien = artista
            ? yo.artistas.find((a) => a.clave === artista)
            : yo.artistas.slice(0, 12).find((a) => !artistasPuestos.has(a.clave) && a.canciones.some((s) => !sonadas.has(idDe(s))));
        if (!quien) return null;
        const suyas = barajarCon(quien.canciones.filter((s) => !sonadas.has(idDe(s))), azar)
            .sort((a, b) => Math.min(3, yo.veces(b)) - Math.min(3, yo.veces(a)));
        return {
            tipo: 'artista', dato: { artista: quien.nombre, clave: quien.clave, semana: quien.semana },
            canciones: suyas.slice(0, POR_BLOQUE), semillas: semillasDeCanciones(suyas), suyas: 2,
        };
    },

    /** Lo que sueles poner a esta hora, de lo que tienes. */
    hora(yo, { sonadas, azar }) {
        const tramo = tramoDelDia(new Date(yo.ahora));
        const cuenta = new Map();
        for (const e of yo.escuchas) {
            const s = yo.porClave.get(e.clave);
            if (s && tramoDelDia(new Date(e.t)) === tramo) cuenta.set(s, (cuenta.get(s) ?? 0) + 1);
        }
        // Con pocas escuchas a esta hora no es una costumbre
        if (cuenta.size < MINIMO_BLOQUE + 1) return null;
        const suyas = [...cuenta].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([s]) => s);
        return { tipo: 'hora', dato: { tramo }, canciones: surtido(barajarCon(suyas, azar), { sonadas }) };
    },

    olvidadas(yo, { sonadas, azar }) {
        const limite = yo.ahora - DIAS_OLVIDO * DIA;
        const viejas = yo.canciones.filter((s) => yo.veces(s) >= 2 && yo.ultima(s) && yo.ultima(s) < limite);
        const canciones = surtido(barajarCon(viejas, azar), { sonadas });
        const mas = canciones[0];
        return { tipo: 'olvidadas', dato: { dias: mas ? Math.floor((yo.ahora - yo.ultima(mas)) / DIA) : 0 }, canciones };
    },

    favoritas(yo, { sonadas, azar }) {
        const todas = yo.canciones.filter(yo.esFavorita);
        return { tipo: 'favoritas', dato: { n: todas.length }, canciones: surtido(barajarCon(todas, azar), { sonadas }) };
    },

    fijas(yo, { sonadas }) {
        const top = yo.canciones.filter((s) => yo.veces(s) >= 3).sort((a, b) => yo.veces(b) - yo.veces(a));
        const canciones = surtido(top, { sonadas });
        return { tipo: 'fijas', dato: { veces: canciones[0] ? yo.veces(canciones[0]) : 0 }, canciones };
    },

    estreno(yo, { sonadas, azar }) {
        const nuevas = yo.canciones.filter((s) => yo.veces(s) === 0);
        return { tipo: 'estreno', dato: { n: nuevas.length }, canciones: surtido(barajarCon(nuevas, azar), { sonadas }) };
    },

    /** Una que conoces para entrar y, detrás, solo canciones que no tienes. */
    descubrir(yo, { sonadas, azar, artistasPuestos }) {
        const quien = barajarCon(yo.artistas.slice(0, 8), azar).sort((a, b) => artistasPuestos.has(a.clave) - artistasPuestos.has(b.clave))[0];
        const conocida = quien && barajarCon(quien.canciones, azar).find((s) => s.videoId && !sonadas.has(idDe(s)));
        if (!conocida) return null;
        return {
            tipo: 'descubrir', dato: { artista: quien.nombre, clave: quien.clave }, canciones: [conocida],
            semillas: [conocida.videoId], suyas: 1, soloNuevas: true, necesitaNube: true,
        };
    },

    /**
     * Más tranquilo o con más caña. No hay ritmo ni género guardados, pero sí el
     * volumen real de cada canción (plan 12): las que suenan más suaves de las
     * tuyas son, casi siempre, las tranquilas.
     */
    tranquilo: (yo, o) => porVolumen(yo, o, 'tranquilo'),
    cana: (yo, o) => porVolumen(yo, o, 'cana'),
};

function porVolumen(yo, { sonadas, azar }, tipo) {
    const medidas = yo.canciones.filter((s) => Number.isFinite(s.loudness?.lufs)).sort((a, b) => a.loudness.lufs - b.loudness.lufs);
    if (medidas.length < 8) return null;
    const corte = Math.max(MINIMO_BLOQUE + 1, Math.ceil(medidas.length * 0.3));
    const grupo = tipo === 'tranquilo' ? medidas.slice(0, corte) : medidas.slice(-corte);
    return { tipo, dato: {}, canciones: surtido(barajarCon(grupo, azar), { sonadas }) };
}

/** ¿Tiene bastante para sonar? Lo que espera a la nube puede empezar con una. */
const vale = (b) => Boolean(b) && b.canciones.length >= (b.necesitaNube || (b.semillas?.length && b.tipo === 'artista') ? 1 : MINIMO_BLOQUE);

/** Un bloque de un tipo concreto (una petición), o null si no hay bastante para él. Pura. */
export function bloqueDe(tipo, yo, { sonadas = new Set(), artistasPuestos = new Set(), azar = Math.random, artista } = {}) {
    const b = FABRICA[tipo]?.(yo, { sonadas, artistasPuestos, azar, artista });
    return vale(b) ? b : null;
}

/**
 * El siguiente bloque del turno. `estado`: { turno, sonadas, artistasPuestos,
 * ultimo }. Con `soloMias`, sin los que necesitan la nube. Si nada llega al
 * mínimo (una biblioteca corta), pone de todo lo que haya. Pura (salvo `azar`).
 * Devuelve { bloque, turno }.
 */
export function siguienteBloque(yo, { turno = 0, sonadas = new Set(), artistasPuestos = new Set(), ultimo = null, soloMias = false, muchas = false, azar = Math.random } = {}) {
    // Con «muchas» que no tienes, descubrir sale el doble
    const orden = muchas ? TURNO.flatMap((t, i) => (i % 3 === 2 && t !== 'descubrir' ? ['descubrir', t] : [t])) : TURNO;
    for (let paso = 0; paso < orden.length; paso++) {
        const i = (turno + paso) % orden.length;
        const tipo = orden[i];
        if (soloMias && tipo === 'descubrir') continue;
        if (tipo === ultimo && tipo !== 'artista') continue;
        const bloque = bloqueDe(tipo, yo, { sonadas, artistasPuestos, azar });
        // Solo con lo tuyo, un artista con una canción no hace un bloque
        if (bloque && !(soloMias && bloque.canciones.length < MINIMO_BLOQUE)) return { bloque, turno: i + 1 };
    }
    const mezcla = surtido(barajarCon(yo.canciones, azar), { sonadas, porArtista: POR_BLOQUE });
    const canciones = mezcla.length ? mezcla : surtido(barajarCon(yo.canciones, azar), { sonadas: new Set(), porArtista: POR_BLOQUE });
    return { bloque: canciones.length ? { tipo: 'mezcla', dato: {}, canciones } : null, turno: turno + 1 };
}

/** Una de las mezclas de la nube, como canción de la cola que se escucha desde allí. */
export function deLaNube(c) {
    const { radio, ...resto } = c;
    return radio ? { ...resto, nube: true, src: `nube://${c.videoId}` } : c;
}

/**
 * Completa un bloque con las mezclas de sus semillas: las tuyas que ya llevaba
 * (como mucho `suyas`) y, detrás, parecidas. Empieza por una que ya tienes, que
 * suena al momento mientras las demás se preparan. Pura.
 */
export function completarBloque(bloque, mezclas, { biblioteca = [], sonadas = new Set(), nuevas = 'alguna' } = {}) {
    const candidatas = juntarMezclas(mezclas);
    if (!candidatas.length || nuevas === 'ninguna') return bloque;
    const base = bloque.canciones.slice(0, bloque.suyas ?? 0);
    const tuyas = new Set(biblioteca.filter((s) => !s.nube).map((s) => s.videoId));
    const fuera = new Set([...sonadas, ...base.map((s) => s.videoId)]);
    const hueco = POR_BLOQUE - base.length;
    const sirven = bloque.soloNuevas ? candidatas.filter((c) => !tuyas.has(c.id)) : candidatas;
    const elegidas = elegir(sirven, {
        sonadas: fuera, biblioteca, n: hueco,
        recientes: base.map(claveArtista), conocidos: new Set(base.map(claveArtista)),
    }).map(deLaNube);
    const canciones = [...base, ...elegidas];
    // Sin casi nada parecido, mejor el bloque como estaba
    if (canciones.length < MINIMO_BLOQUE && bloque.canciones.length >= canciones.length) return bloque;
    // La primera, una que suene ya
    const i = canciones.findIndex((s) => !s.nube);
    if (i > 0) canciones.unshift(...canciones.splice(i, 1));
    return { ...bloque, canciones };
}

/** Apunta un bloque como puesto: la memoria de lo que ha sonado y de los artistas. Pura. */
export function recordar({ sonadas, artistasPuestos }, bloque, cuantas = Infinity) {
    const tope = Math.max(POR_BLOQUE, Math.min(MEMORIA, Math.floor(cuantas / 2)));
    const memoria = [...new Set([...sonadas, ...bloque.canciones.map(idDe)])].slice(-tope);
    const artistas = bloque.dato?.clave ? [...artistasPuestos, bloque.dato.clave].slice(-8) : [...artistasPuestos];
    return { sonadas: new Set(memoria), artistasPuestos: new Set(artistas) };
}

// ── Peticiones, sin IA (la fase 3 cambia solo esta función) ──

const LLANO = (t) => normalizarArtista(t).replace(/[«»"'“”¿?¡!.,;:()]/g, ' ').replace(/\s+/g, ' ').trim();

/** Palabras que piden algo que el DJ ya sabe hacer con lo tuyo, en los seis idiomas. */
const REGLAS = [
    ['soloMias', /\b(solo|only|nur|seulement|so|apenas)\b.*\b(mias?|mis|mine|my|meine|mes|miennes|minhas)\b|只.*我/],
    ['tranquilo', /\b(tranquil\w*|calmad\w*|relajad\w*|relax\w*|suave\w*|chill|calm\w*|quiet|mellow|ruhig\w*|entspann\w*|calme\w*|doux|douce|calmo|calma|sossegad\w*)\b|安静|轻松|舒缓/],
    ['cana', /\b(cana|marcha|energi\w*|fuerte|movid\w*|animad\w*|upbeat|energetic|louder|power|schneller|kraft\w*|energie\w*|energique|peche|agitad\w*|animado)\b|动感|有劲|嗨/],
    ['descubrir', /\b(nuev[oa]s?|descubr\w*|no conozc\w*|new(?= (?:music|songs?|stuff|ones?)\b|$)|discover\w*|neues?|entdeck\w*|nouve\w*|decouv\w*|nov[oa]s?|descobr\w*)\b|新歌|发现/],
    ['favoritas', /\b(favorit\w*|favourit\w*|lieblings\w*|prefere\w*)\b|收藏|最爱/],
    ['olvidadas', /\b(olvidad\w*|hace tiempo|antigu\w* mias|forgotten|long time|vergessen\w*|oublie\w*|esquecid\w*)\b|很久/],
];
const RELLENO = /^(?:(?:oye|dj|hey|ponme|pon|quiero|me apetece|escuchar|oir|algo|de|del|musica|canciones|un poco|play|put on|i want|some|something|music|songs|by|spiel|mach|musik|von|etwas|mets|joue|je veux|de la|du|musique|toca|quero|ouvir|musicas?|la|el|los|las)\s+)+/;

/**
 * Qué se pide: { tipo } si el DJ sabe hacerlo con lo tuyo, { tipo: 'artista',
 * artista } si nombra a uno de tu biblioteca, o { tipo: 'busqueda', busqueda }
 * para todo lo demás. Pura.
 */
export function entenderPeticion(texto, yo) {
    const llano = LLANO(texto);
    if (!llano) return null;
    const limpio = llano.replace(RELLENO, '').trim() || llano;
    // El artista gana a las palabras sueltas: «Los Suaves» no pide algo suave.
    // El de nombre más largo, y entero: «ana» no está en «manana»
    const nombrado = (yo?.artistas ?? [])
        .filter((a) => a.clave.length >= 2 && ` ${llano} `.includes(` ${LLANO(a.clave)} `))
        .sort((a, b) => b.clave.length - a.clave.length)[0];
    if (nombrado) return { tipo: 'artista', artista: nombrado.clave };
    // Una frase con más miga («rock tranquilo de los 90») se busca tal cual
    if (limpio.split(' ').length <= 4) {
        const regla = REGLAS.find(([, re]) => re.test(llano));
        if (regla) return { tipo: regla[0] };
    }
    return { tipo: 'busqueda', busqueda: limpio };
}

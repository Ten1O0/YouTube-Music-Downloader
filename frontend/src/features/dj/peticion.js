/**
 * Qué se le pide al DJ (plan 32, fase 2). Funciones puras, sin DOM ni red.
 *
 * Primero, las reglas: sacan de la frase lo que se reconoce sin dudar —una lista
 * tuya, favoritas, descargadas, «más como esta», un artista o una canción que
 * tienes—. Si con eso está todo dicho, no hace falta más y es al momento.
 *
 * Lo que queda sin entender («para una barbacoa», «la de Stay With Me») se le
 * pregunta al modelo (backend/dj.py), que devuelve una ficha con campos fijos.
 * `juntar` la une a lo de las reglas en un plan:
 *
 *     { accion, estilo, cancion, artistas, lista, fuente, energia, evitar }
 *
 * Los nombres de tus listas y tu biblioteca no salen del dispositivo: al modelo
 * solo le llegan la frase y, como mucho, unas pocas `pistas` (artistas y
 * canciones tuyos que suenan como algo de lo dicho: «esto pa» → Estopa).
 */

/** Sin tildes ni mayúsculas y con las mismas posiciones que el original, para poder recortarlo. */
const plegar = (t) => [...String(t ?? '')].map((c) => (c.length > 1 ? ' ' : (c.normalize('NFD')[0] ?? c).toLowerCase()[0] ?? ' ')).join('');
const comun = (t) => [...String(t ?? '').normalize('NFC')].map((c) => (c.length > 1 ? ' ' : c)).join('');
const palabras = (t) => plegar(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
export const llano = (t) => palabras(t).join(' ');
const pegado = (t) => palabras(t).join('');

// ── Lo que se dice sin querer decir nada ──

// Con el micrófono, «oye DJ» llega a veces como «o Dj», «VJ» o «baby Jake»
const AL_EMPEZAR = /^(?:(?:(?:baby|lady|oye) jake|vj|(?:o|hoy)(?= d\.? ?j)|oye|hey|hola|eh+|ey|bueno|vale|a ver|mira|dj|d\.? ?j\.?|por favor|mmm+|ehm*)(?![\p{L}\p{N}])[\s,.:;!¡]*)+/u;
const SUELTAS = /(?<![\p{L}\p{N}])(?:no se muy bien que (?:escuchar|poner)|no se si sabes (?:cual|lo que) (?:te )?digo|yo que se|no se|o sea|en plan|del rollo|plan|y demas|cosas que ya sabes|ya sabes|y (?:las |los )?(?:cosas|vainas|movidas|gente|temas|grupos) (?:asi|(?:de ese|del|por el) (?:estilo|palo|rollo))|por el estilo|del estilo(?! de)|por favor|porfa(?:vor)?|please|bitte|s'il te plait|mmm+|ehm+)(?![\p{L}\p{N}])[\s,.]*/gu;
const REPETIDO = /(?<![\p{L}\p{N}])([\p{L}\p{N}]+(?:\s+[\p{L}\p{N}]+){0,3})(?:[\s,.…]+\1(?![\p{L}\p{N}]))+/gu;

/** Quita de `texto` lo que encaje con `re`, buscando sin tildes. */
function sin(texto, re, por = ' ') {
    const p = plegar(texto);
    let salida = '';
    let desde = 0;
    for (const m of p.matchAll(re.global ? re : new RegExp(re, `${re.flags}g`))) {
        salida += texto.slice(desde, m.index) + (typeof por === 'function' ? por(m, texto) : por);
        desde = m.index + m[0].length;
    }
    return salida + texto.slice(desde);
}
const arreglar = (t) => t.replace(/\s+/g, ' ').replace(/\s+([,.;:?!])/g, '$1').replace(/^[\s,.;:]+|[\s,;:]+$/g, '');

/** La petición sin muletillas ni lo que se repite al dudar. Si no queda nada, tal cual. */
export function limpiarHabla(texto) {
    const t = comun(texto).replace(/\s+/g, ' ').trim();
    let limpio = sin(t, AL_EMPEZAR, '');
    limpio = sin(limpio, SUELTAS, (m) => (m[0].includes(',') ? ', ' : ' '));
    limpio = sin(limpio, REPETIDO, (m, x) => x.slice(m.index, m.index + m[1].length));
    limpio = arreglar(limpio);
    return palabras(limpio).length ? limpio : t;
}

// ── Lo que se reconoce sin dudar, en los seis idiomas ──

const B = '(?<![\\p{L}\\p{N}])';
const F = '(?![\\p{L}\\p{N}])';
const re = (s) => new RegExp(`${B}(?:${s})${F}`, 'u');
/** «de las que tengo», «solo mis canciones»: lo que acompaña a la fuente y se va con ella. */
const ANTES = '(?:(?:pero|solo|solamente|only|just|nur|seulement|apenas|de|del|dentro de|entre|from|of|aus|von|en|con|que tenga(?: asi)?(?: como)?(?: de)?) )*(?:(?:las?|los?|el|mis?|my|the|meine[nr]?|mes|minhas|meus|canciones|musica|temas|songs|music|lieder|titres|musicas) )*(?:de (?:las?|mis?) )?';
const FUENTES = [
    ['favoritas', re(`${ANTES}(?:(?:que )?(?:tengo |estan )?(?:con|en) (?:corazon|favorit\\p{L}*)|favorit\\p{L}*|favourit\\p{L}*|lieblings\\p{L}*|prefere\\p{L}*|preferid\\p{L}*)(?: songs| canciones| musicas)?`), /收藏|最爱/u],
    ['descargadas', re(`${ANTES}(?:(?:algo )?(?:que )?(?:ya )?(?:tengo |tenga |estan |he |puedo |pueda |i have |i |ich |j'ai )*(?:oir |escuchar )?)?(?:descargad\\p{L}*|bajad[ao]s|sin (?:conexion|internet|cobertura|datos)|offline|downloaded|heruntergeladen\\p{L}*|telecharge\\p{L}*|hors ligne|baixad\\p{L}*|sem internet)`), /已下载|离线/u],
    ['mias', re(`${ANTES}(?:(?:lo |las |los )?que (?:ya )?tengo(?: ya)?(?: guardad\\p{L}*)?(?: en (?:mi|la) biblioteca)?|guardad[ao]s?|lo mio|(?:solo )?(?:las |los )?mi[ao]s|biblioteca|playlists?|listas?|only mine|my (?:own )?(?:songs|music|library|playlists?)|saved(?: songs)?|(?:nur )?meine(?: lieder| musik)?|(?:les )?miennes|ma (?:musique|bibliotheque)|(?:as )?minhas|minha (?:musica|biblioteca))`), /只.*我|我的(?:歌|音乐)/u],
];
/** Con esto delante, un nombre parecido al de una lista es esa lista. */
const PISTA_LISTA = re('playlists?|listas?|la de|liste|lista de reproduccion');
const SIGUE = /^(?:pero|y|but|and|aber|und|mais|et|mas|e)(?![\p{L}\p{N}]) /u;
const COMO_ESTA = [
    re("(?:(?:pon|ponme|dame|quiero) )?(?:(?:mas|otras?|algo|cosas|canciones|temas|musica|algun[ao]?) )*(?:como|parecid\\p{L}* a|similar\\p{L}* a|del estilo de|del palo de) (?:est[aeo]s?|(?:la|lo) que (?:esta sonando|suena(?: ahora)?|estoy (?:oyendo|escuchando)))(?: que suena| que esta sonando| cancion)?|(?:pon |ponme )?mas asi|sigue (?:por ahi|asi)|more (?:like this|of this)|similar songs|mehr (?:davon|wie das|so was)|(?:plus|encore) comme (?:ca|celle ci)|mais (?:assim|como ess[ae])"),
    /类似|像这首/u,
];
const CAMBIAR = [
    re("otra cosa|otro estilo|otro rollo|(?:el )?siguiente(?: estilo)?|cambia(?:me)?(?: (?:de )?(?:estilo|tercio|rollo|musica|esto|la musica))?|sorprendeme|(?:pon |ponme )?lo que (?:tu )?(?:quieras|veas|te apetezca)|elige(?: tu)?|recomiendame(?: tu)?(?: algo)?|te lo dejo (?:a ti|en tus manos)|(?:esto |esta )?me aburre(?:s)?|no me (?:gusta|apetece|convence)(?: esto| esta| nada)?|paso|something else|surprise me|you choose|change (?:it|style)|was anderes|uberrasch mich|autre chose|surprends moi|outra coisa|surpreenda me"),
    /换一个|换个风格|随便/u,
];
/** Cuánta energía, sin más («más movido»)… */
const MAS_ALTA = [re('(?:(?:pero|algo|un poco|bastante|mas|muy|con|dame) )*(?:cana|marcha|energi\\p{L}*|fuerte|duro|movid\\p{L}*|animad\\p{L}*|sube (?:el|la) \\p{L}+|upbeat|energetic|louder|power|schneller|kraft\\p{L}*|energique|peche|agitad\\p{L}*)'), /动感|有劲|嗨/u];
const MAS_BAJA = [re('(?:(?:pero|algo|un poco|bastante|mas|muy) )*(?:tranquil\\p{L}*|calmad\\p{L}*|suave\\p{L}*|suavecit\\p{L}*|lent[ao]s?|calm\\p{L}*|quiet|mellow|slow\\p{L}*|ruhig\\p{L}*|calme\\p{L}*|doux|douce|calmo|calma|sossegad\\p{L}*)'), /安静|舒缓/u];
/** …y para qué momento o con qué ánimo: además de energía, es algo que buscar («de ruptura»). */
const PARA_ALTA = [re('anime[ns]?|animar\\p{L}*|alegr\\p{L}*|bail\\p{L}*|fiesta|correr|entrenar|gimnasio|gym|party|dance|workout|happy|tanz\\p{L}*|danser|fete|dancar|festa'), /跳舞/u];
const PARA_BAJA = [re('relaj\\p{L}*|relax\\p{L}*|chill|trist\\p{L}*|romantic\\p{L}*|ruptura|desamor|melancol\\p{L}*|dormir|siesta|cenar|sad|sleep|entspann\\p{L}*|traurig\\p{L}*|triste\\p{L}*'), /轻松|睡/u];
const ALTA = [...MAS_ALTA, ...PARA_ALTA];
const BAJA = [...MAS_BAJA, ...PARA_BAJA];
const NUEVAS = [re("nuev[ao]s?|que no (?:tenga|conozca)|no conozc\\p{L}*|descubr\\p{L}*|new(?= (?:music|songs?|stuff|ones?)|$)|discover\\p{L}*|neues?|entdeck\\p{L}*|nouve\\p{L}*|decouv\\p{L}*|nov[ao]s?|descobr\\p{L}*"), /新歌|发现/u];
const OLVIDADAS = [re("olvidad\\p{L}*|(?:que )?hace (?:mucho )?(?:tiempo )?que no (?:oigo|escucho|suenan)|hace tiempo|forgotten|long time|vergessen\\p{L}*|oublie\\p{L}*|esquecid\\p{L}*"), /很久/u];
const NEGACION = re("nada de|que no (?:sea|suene|haya)\\p{L}*|quita|sin|excepto|menos|tampoco|no (?:quiero|pongas|me pongas)|without|no more|except|ohne|kein\\p{L}*|sans|pas de|sem");
/** «Que no suene X», «nada de X ni de Y»: lo que no se quiere, hasta la coma o el «pero». */
const FUERA = re("(?:nada de|que no (?:suenen?|sean?|haya|salga)|quita(?:me)?|no (?:me )?pongas|no quiero(?: (?:oir|escuchar))?|excepto|menos|no more|kein\\p{L}*|pas de)((?: [^,.;:!?]+?)+?)(?=(?: pero| solo| por favor)(?![\\p{L}])|[,.;:!?]|$)");
/** Lo que se le pide a un asistente y no a un DJ. */
const NO_MUSICAL = [
    /^(?:pero )?(?:cuantos?|cuantas?|que (?:tiempo|hora|dia)|quien|donde|llama(?:r|me)? a|manda(?:le)?|envia(?:le)?|escribe(?:le)?|(?:pon|ponme|quita) (?:la|una|el|un) (?:alarma|temporizador|gps)|recuerdame|navega|llevame a|how (?:much|many)|what(?:'s| is)? (?:the )?(?:time|weather)|who|where|call|text|send|set an? (?:alarm|timer)|remind me|wie (?:viel|spat|wird)|wer|ruf|combien|quelle heure|appelle|envoie|quanto e|que horas|liga(?:r)? para|manda uma)(?![\p{L}\p{N}])/u,
    /天气|几点|打电话/u,
];
/** Lo que solo acompaña: con esto y nada más, no queda nada por entender. */
const RELLENO = new Set(('oye dj hey pon ponme ponmelo pongas quiero quisiera me apetece escuchar oir algo de del musica cancion canciones tema temas un una uno poco rato la el lo los las y o a al '
    + 'con para en mas muy pero que solo solamente mi mis tu tuyo asi como ahora venga dale bien buena bueno buenas esta esto este otro otra play put on i want some something music songs song by of from the my more only just and with '
    + 'spiel mach musik von etwas mehr und mit nur mets joue je veux du des le les plus musique toca toque quero ouvir musicas os as um uma mais so da do nada creo tenga sea sean haya voy dame ir ni eso tipo cosa cosas').split(' '));
const VACIAS = new Set(('para el la los las de del con y mi mis en a lista playlist canciones musica temas the my for songs music').split(' '));

const hay = (res, t) => [res].flat().some((r) => r.test(plegar(t)));
const quitar = (res, t) => arreglar([res].flat().reduce((x, r) => sin(x, r), t));
/** Lo mismo en chino, que no separa las palabras. */
const RELLENO_ZH = /[来点放首歌曲一些我要听想给个的吧音乐播]/gu;
const loQueQueda = (t) => palabras(t.replace(RELLENO_ZH, '')).filter((p) => !RELLENO.has(p));

// ── Parecidos: lo mal oído y lo mal escrito ──

/** Letras que cambian de una palabra a otra (Levenshtein), hasta `tope`. */
function distancia(a, b, tope) {
    if (Math.abs(a.length - b.length) > tope) return tope + 1;
    let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const nueva = [i];
        for (let j = 1; j <= b.length; j++) nueva.push(Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] !== b[j - 1])));
        fila = nueva;
    }
    return fila[b.length];
}

/** ¿Es el mismo nombre, dicho o escrito un poco distinto? «Nikone» y «Nicone»; en los cortos, exacto. Pura. */
export function mismoNombre(a, b) {
    const x = pegado(a);
    const y = pegado(b);
    if (!x || !y) return false;
    if (x === y) return true;
    // Los números no se oyen mal: «Tema 7» no es «Tema 0»
    if (x.replace(/\D/g, '') !== y.replace(/\D/g, '')) return false;
    const corto = Math.min(x.length, y.length);
    const tope = corto >= 9 ? 2 : corto >= 5 ? 1 : 0;
    return tope > 0 && distancia(x, y, tope) <= tope;
}

/** Los `nombres` que suenan como algo de lo dicho, juntando hasta cuatro palabras («esto pa» → Estopa). */
function suenanComo(ps, nombres, tope) {
    const ventanas = [];
    for (let i = 0; i < ps.length; i++) {
        for (let n = 1; n <= 4 && i + n <= ps.length; n++) {
            const v = ps.slice(i, i + n);
            if (v.some((p) => !RELLENO.has(p) && !VACIAS.has(p))) ventanas.push(v.join(' '));
        }
    }
    const salen = [];
    for (const nombre of nombres) {
        if (salen.length >= tope) break;
        if (pegado(nombre).length >= 4 && ventanas.some((v) => mismoNombre(v, nombre))) salen.push(nombre);
    }
    return salen;
}

/** El nombre más largo que está entero en la frase («ana» no está en «mañana»). */
function nombrado(texto, nombres) {
    const t = ` ${llano(texto)} `;
    let mejor = null;
    for (const n of nombres) {
        const l = llano(n);
        if (l.length >= 2 && !RELLENO.has(l) && t.includes(` ${l} `) && l.length > llano(mejor ?? '').length) mejor = n;
    }
    return mejor;
}
const quitarNombre = (texto, nombre) => arreglar(sin(texto, new RegExp(`${B}${palabras(nombre).join('[^\\p{L}\\p{N}]+')}${F}`, 'gu')));

/** La lista tuya que se nombra, o null. Con «la lista de…» basta con que coincida lo que la distingue. */
function listaNombrada(texto, listas) {
    const dichas = palabras(texto);
    const queda = llano(quitar(PISTA_LISTA, texto)).replace(/^(?:(?:pon|ponme|quiero|escuchar|play|musica) )+/, '');
    const entera = listas.find((l) => llano(l) && llano(l) === queda);
    if (entera) return entera;
    if (!hay(PISTA_LISTA, texto)) return null;
    let mejor = null;
    let puntos = 0;
    for (const l of listas) {
        const suyas = palabras(l).filter((p) => !VACIAS.has(p) && !/^\d+$/.test(p));
        const van = suyas.filter((p) => dichas.some((d) => mismoNombre(d, p))).length;
        const p = suyas.length ? van / suyas.length : 0;
        if (p >= 0.5 && p > puntos) { mejor = l; puntos = p; }
    }
    return mejor;
}

/**
 * Lo que las reglas sacan de la frase. `tuyo`: { artistas, canciones, listas },
 * todo nombres. Pura.
 *
 * `resto` es lo que queda sin entender (vacío: no hace falta el modelo) y
 * `pregunta`, lo que se le pregunta: la frase sin la fuente ni la lista.
 */
export function leerPeticion(texto, { artistas = [], canciones = [], listas = [] } = {}) {
    let frase = limpiarHabla(texto);
    // «Pero más movido», «y de los 90»: sigue con lo que se pidió antes
    const sigue = SIGUE.test(plegar(frase));
    if (!palabras(frase).length && !/\p{L}/u.test(frase)) return null;
    const plan = { accion: 'poner', estilo: '', cancion: '', artistas: [], lista: '', fuente: 'cualquiera', energia: 'igual', evitar: [], nuevas: false, olvidadas: false };
    if (hay(NO_MUSICAL, frase.replace(/^[^\p{L}\p{N}]+/u, ''))) return { plan: { ...plan, accion: 'no_musical' }, resto: '', pregunta: frase, pistas: [], sigue: false };
    frase = arreglar(sin(frase, FUERA, (m, x) => {
        const cosas = x.slice(m.index + m[0].length - m[1].length, m.index + m[0].length);
        plan.evitar.push(...cosas.split(/\s*,\s*|\s+(?:ni|y|o|and|or|und|oder|et|ou|e)\s+/iu).map((c) => sinRelleno(c)).filter(Boolean));
        return ' ';
    }));
    plan.evitar = plan.evitar.slice(0, 3);
    const niega = hay(NEGACION, frase);

    // Los nombres propios ganan a las palabras sueltas: «Los Suaves» no pide algo suave.
    // Con un «nada de» por medio no se sabe si se quiere o no: que lo diga el modelo
    let sinNombres = frase;
    if (!niega) {
        const cancion = nombrado(frase, canciones.filter((c) => palabras(c).length > 1));
        const artista = nombrado(cancion ? quitarNombre(frase, cancion) : frase, artistas);
        if (cancion && llano(cancion).length > llano(artista ?? '').length) {
            plan.cancion = cancion;
            sinNombres = quitarNombre(sinNombres, cancion);
        }
        if (artista) {
            plan.artistas = [artista];
            sinNombres = quitarNombre(sinNombres, artista);
        }
    }

    const lista = listaNombrada(sinNombres, listas);
    if (lista) {
        plan.lista = lista;
        const suyas = palabras(lista);
        frase = arreglar(quitar(PISTA_LISTA, sinNombres).split(' ').filter((p) => !suyas.some((s) => mismoNombre(p, s))).join(' '));
        sinNombres = frase;
    }
    for (const [fuente, ...res] of FUENTES) {
        if (plan.lista && fuente === 'mias') break;
        if (!hay(res, sinNombres)) continue;
        plan.fuente = fuente;
        frase = quitar(res, frase);
        sinNombres = quitar(res, sinNombres);
        break;
    }

    let resto = sinNombres;
    if (hay(COMO_ESTA, resto)) {
        plan.accion = 'mas_como_esta';
        resto = quitar(COMO_ESTA, resto);
    }
    const alta = hay(ALTA, resto);
    const baja = hay(BAJA, resto);
    // «Estoy triste, algo que me anime»: gana lo que se busca, no cómo se está
    if (alta || baja) plan.energia = alta ? 'alta' : 'baja';
    // «Como Extremoduro pero más movido»: la energía ya está apuntada, y al modelo lo despista
    frase = quitar([re(`(?:pero|y) ${MAS_ALTA[0].source}`), re(`(?:pero|y) ${MAS_BAJA[0].source}`)], frase);
    plan.nuevas = !niega && hay(NUEVAS, resto);
    plan.olvidadas = !niega && hay(OLVIDADAS, resto);
    const nadaMas = () => {
        const cambia = quitar(CAMBIAR, resto);
        if (plan.accion === 'poner' && cambia !== arreglar(resto) && !loQueQueda(cambia).length) return 'cambiar_estilo';
        const limpio = [ALTA, BAJA, NUEVAS, OLVIDADAS].reduce((t, res) => quitar(res, t), resto);
        return loQueQueda(limpio).length || niega ? null : plan.accion;
    };
    const accion = nadaMas();
    // «Más como esta, me encanta»: lo que se diga alrededor no cambia lo que se pide
    if (plan.accion === 'mas_como_esta') resto = '';
    else if (accion) {
        plan.accion = accion;
        // «Temas tristes, de ruptura»: ya es una búsqueda
        if (accion === 'poner' && hay([...PARA_ALTA, ...PARA_BAJA], resto)) plan.estilo = sinRelleno(quitar([...MAS_ALTA, ...MAS_BAJA], resto));
        resto = '';
    }
    // Sin nada reconocido, «pon música» es que elija el DJ
    if (plan.accion === 'poner' && !resto && !plan.cancion && !plan.artistas.length && !plan.lista && plan.fuente === 'cualquiera'
        && plan.energia === 'igual' && !plan.nuevas && !plan.olvidadas) plan.accion = 'cambiar_estilo';

    const ps = palabras(frase);
    const pistas = resto ? [
        ...suenanComo(ps, artistas, 3).map((nombre) => ({ tipo: 'artista', nombre })),
        ...suenanComo(ps, canciones, 3).map((nombre) => ({ tipo: 'cancion', nombre })),
    ] : [];
    return { plan, resto: arreglar(resto), pregunta: frase, pistas, sigue };
}

/** ¿Está eso, más o menos, en lo que se dijo? El modelo no puede traer un nombre de su cosecha. */
function dicho(nombre, frase) {
    const ps = palabras(frase);
    const n = Math.max(1, palabras(nombre).length);
    for (let i = 0; i < ps.length; i++) {
        for (let k = Math.max(1, n - 1); k <= n + 1; k++) if (mismoNombre(ps.slice(i, i + k).join(' '), nombre)) return true;
    }
    return ` ${ps.join(' ')} `.includes(` ${llano(nombre)} `);
}

/** Del estilo que apunta el modelo, solo lo que se ha dicho: lo demás lo pone de su cosecha. */
function loDicho(estilo, frase) {
    const ps = palabras(frase);
    const es = (p, e) => p === e || mismoNombre(p, e) || (e.length >= 5 && p.length >= 5 && p.slice(0, 5) === e.slice(0, 5));
    return sinRelleno(comun(estilo).split(/[\s,]+/).filter((e) => palabras(e).length && palabras(e).every((x) => ps.some((p) => es(p, x)))).join(' '));
}
/** «Algo como Extremoduro»: lo que va detrás es alguien, aunque el modelo lo apunte como estilo. */
const COMO_ALGUIEN = re('(?:como|tipo|parecid\\p{L}* a|like|wie|comme|similar to) (?:(?:los|las|el|la) )?');
const CITA_CANCION = re('la de|el de|la cancion|el tema|la que (?:se llama|dice)|titulad[ao]|llamad[ao]|the song|called|chanson|lied|titre|faixa');

/** Lo de las reglas y la ficha del modelo, en un plan. Sin ficha (el modelo no está), la frase se busca tal cual. Pura. */
export function juntar({ plan, resto, pregunta, pistas }, ficha) {
    if (!resto) return plan;
    const suyo = Boolean(plan.lista) || plan.fuente !== 'cualquiera';
    const talCual = suyo ? '' : sinRelleno(pregunta);
    if (!ficha) return plan.cancion || plan.artistas.length ? plan : { ...plan, estilo: talCual || sinRelleno(resto) };
    const tuyos = pistas.map((p) => p.nombre);
    const vale = (n) => Boolean(n) && (dicho(n, pregunta) || tuyos.some((t) => mismoNombre(t, n)));
    const evitar = [...new Set([...plan.evitar, ...ficha.evitar.filter(vale)])].slice(0, 3);
    const noQuiere = (n) => evitar.some((x) => mismoNombre(x, n));
    // Un título, solo si se anuncia, si es tuyo o si es casi todo lo dicho: «de la buena» no es una canción
    const titulo = (n) => vale(n) && !noQuiere(n) && (hay(CITA_CANCION, pregunta) || tuyos.some((t) => mismoNombre(t, n)) || loQueQueda(n).length >= loQueQueda(pregunta).length / 2);
    const cancion = plan.cancion || (titulo(ficha.cancion) ? ficha.cancion : '');
    const artistas = [...new Set([...plan.artistas, ...ficha.artistas])]
        .filter((a) => plan.artistas.includes(a) || (vale(a) && !noQuiere(a) && !mismoNombre(a, ficha.estilo) && !mismoNombre(a, cancion)));
    const suEstilo = loDicho(ficha.estilo, pregunta);
    const estilo = noQuiere(suEstilo) || artistas.some((a) => mismoNombre(a, suEstilo)) ? '' : suEstilo;
    if (estilo && !artistas.length && !cancion && llano(pregunta).endsWith(llano(estilo)) && new RegExp(`${COMO_ALGUIEN.source.slice(0, -F.length)}${llano(estilo)}$`, 'u').test(llano(pregunta))) {
        return { ...plan, accion: 'poner', artistas: [estilo], evitar };
    }
    const nada = !estilo && !cancion && !artistas.length && !evitar.length && !suyo && plan.energia === 'igual';
    if (nada && ficha.accion !== 'poner') return { ...plan, accion: ficha.accion };
    return {
        ...plan, accion: 'poner', cancion, artistas, evitar,
        // Lo que ha entendido no estaba en la frase: mejor buscarla como se dijo
        estilo: estilo || (cancion || artistas.length || evitar.length ? '' : talCual),
    };
}

/** «Pero más movido»: lo que se pidió antes, con lo que cambia ahora. Pura. */
export function seguirCon(anterior, plan) {
    if (!anterior || plan.accion !== 'poner' || plan.cancion || plan.artistas.length || plan.lista) return plan;
    return {
        ...anterior,
        estilo: [anterior.estilo, plan.estilo].filter(Boolean).join(' '),
        fuente: plan.fuente === 'cualquiera' ? anterior.fuente : plan.fuente,
        energia: plan.energia === 'igual' ? anterior.energia : plan.energia,
        evitar: plan.evitar, nuevas: plan.nuevas || anterior.nuevas,
    };
}

/** La frase para buscarla: sin el «ponme algo de» del principio, con sus tildes. */
export function sinRelleno(texto) {
    const ps = [...arreglar(comun(texto)).matchAll(/[\p{L}\p{N}]+/gu)];
    const t = arreglar(comun(texto));
    // «lo-fi» no es un «lo» suelto
    const i = ps.findIndex((m) => !RELLENO.has(llano(m[0])) || t[m.index + m[0].length] === '-');
    return i < 0 ? '' : t.slice(ps[i].index).replace(/[^\p{L}\p{N}]+$/u, '');
}

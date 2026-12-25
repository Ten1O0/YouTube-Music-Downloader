/**
 * El año, día a día (plan 35): lo que se dibuja en el disco y se cuenta en cada
 * pantalla de «Tu año en un disco».
 *
 * Función pura sobre las mismas escuchas que `calcularResumen`. Un día es su
 * número dentro del año (0, el 1 de enero), en la hora local.
 */

import { normalizarArtista } from '../../core/titles.js';
import { claveCancion, nombreMasUsado, relojLocal } from './resumen.js';

const MS_POR_DIA = 86_400_000;
/** Los que tienen color propio en el disco; los demás comparten uno. */
export const CON_COLOR = 6;
/** Con más hueco que este antes de la primera escucha, el disco empieza donde empezó la música. */
const HUECO_AL_PRINCIPIO = 28;

/** El día del año (0, 1, 2…) como fecha, a medianoche UTC: para darle formato con `timeZone: 'UTC'`. */
export const fechaDeDia = (anio, dia) => new Date(Date.UTC(anio, 0, 1 + dia));

/** El mes (0-11) de un día del año. */
export const mesDeDia = (anio, dia) => fechaDeDia(anio, dia).getUTCMonth();

/** De más a menos; con empate, por la clave, para que no dependa del orden de llegada. */
const deMasAMenos = (cuentas) => [...cuentas].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
const sumar = (mapa, clave, n = 1) => mapa.set(clave, (mapa.get(clave) ?? 0) + n);
const porciento = (parte, todo) => (todo > 0 ? Math.round((100 * parte) / todo) : 0);

/** La carrera de los cinco primeros: minutos acumulados al acabar cada mes, y quién iba delante. */
function carreraDe(artistas, meses) {
    if (artistas.length < 3 || meses.length < 3) return null;
    const acumulado = artistas.map((a) => {
        let suma = 0;
        return meses.map((m) => (suma += a.porMes[m]));
    });
    const lider = meses.map((_, i) => artistas.reduce((mejor, _a, k) => (acumulado[k][i] > acumulado[mejor][i] ? k : mejor), 0));
    return { artistas, meses, acumulado, lider };
}

/**
 * El año surco a surco.
 *
 * @param ahora Hasta cuándo ha llegado el año, si es el que está en curso.
 */
export function leerSurcos(escuchas, { anio, zonaHoraria, ahora = Date.now() } = {}) {
    const partesDe = relojLocal(zonaHoraria);
    const base = Math.floor(Date.UTC(anio, 0, 1) / MS_POR_DIA);
    const dias = Math.round((Date.UTC(anio + 1, 0, 1) - Date.UTC(anio, 0, 1)) / MS_POR_DIA);
    const hoy = partesDe(ahora);
    const ultimo = hoy.anio === anio ? hoy.dia - base : dias - 1;

    const filas = [];
    for (const e of Array.isArray(escuchas) ? escuchas : []) {
        const t = Number(e?.t);
        if (!Number.isFinite(t)) continue;
        const p = partesDe(t);
        if (p.anio !== anio) continue;
        const s = Number(e.segundos);
        filas.push({ t, dia: p.dia - base, hora: p.hora, minuto: p.minuto, s: s > 0 ? s : 0, clave: claveCancion(e), artista: normalizarArtista(e.artista), e });
    }
    filas.sort((a, b) => a.t - b.t);

    const minutos = new Array(dias).fill(0);
    const horas = new Array(24).fill(0);
    const canciones = new Map();
    const artistas = new Map();
    const porDia = Array.from({ length: dias }, () => new Map());
    const porHora = Array.from({ length: 24 }, () => new Map());
    let segundos = 0;

    for (const f of filas) {
        segundos += f.s;
        minutos[f.dia] += f.s / 60;
        horas[f.hora] += f.s / 60;
        sumar(porDia[f.dia], f.clave);
        sumar(porHora[f.hora], f.clave);

        const c = canciones.get(f.clave) ?? {
            clave: f.clave, videoId: f.e.videoId || '', artista: f.e.artista || '', cancion: f.e.cancion || '',
            claveArtista: f.artista, escuchas: 0, segundos: 0, dias: new Map(),
        };
        c.escuchas++;
        c.segundos += f.s;
        sumar(c.dias, f.dia);
        canciones.set(f.clave, c);

        if (!f.artista) continue;
        const a = artistas.get(f.artista) ?? {
            clave: f.artista, nombres: new Map(), segundos: 0, dias: new Set(), porMes: new Array(12).fill(0), canciones: new Map(),
        };
        a.segundos += f.s;
        a.dias.add(f.dia);
        a.porMes[mesDeDia(anio, f.dia)] += f.s / 60;
        sumar(a.nombres, f.e.artista);
        sumar(a.canciones, f.clave);
        artistas.set(f.artista, a);
    }

    // Mismo orden que calcularResumen: las canciones por escuchas y los artistas por minutos
    const rankingCanciones = [...canciones.values()]
        .sort((x, y) => y.escuchas - x.escuchas || y.segundos - x.segundos || x.cancion.localeCompare(y.cancion));
    const rankingArtistas = [...artistas.values()]
        .map((a) => ({
            clave: a.clave, artista: nombreMasUsado(a.nombres), segundos: a.segundos, dias: a.dias, porMes: a.porMes,
            cancion: canciones.get(deMasAMenos(a.canciones)[0][0]),
        }))
        .sort((x, y) => y.segundos - x.segundos || x.artista.localeCompare(y.artista));

    const colorDe = new Map(rankingArtistas.slice(0, CON_COLOR).map((a, i) => [a.clave, i]));
    const masPuesta = (cuentas) => {
        if (!cuentas.size) return null;
        const [clave, veces] = deMasAMenos(cuentas)[0];
        return { cancion: canciones.get(clave), veces };
    };
    const deDia = porDia.map(masPuesta);

    const primera = filas[0] ? { dia: filas[0].dia, hora: filas[0].hora, minuto: filas[0].minuto, cancion: canciones.get(filas[0].clave) } : null;
    const conMusica = minutos.flatMap((m, d) => (porDia[d].size ? [d] : []));
    const meses = conMusica.length
        ? Array.from({ length: mesDeDia(anio, conMusica.at(-1)) - mesDeDia(anio, conMusica[0]) + 1 }, (_, i) => mesDeDia(anio, conMusica[0]) + i)
        : [];

    const diaRecord = minutos.reduce((mejor, m, d) => (m > minutos[mejor] ? d : mejor), 0);
    const orden = [...minutos].sort((a, b) => b - a);
    const total = segundos / 60;
    // El día 0 cae en este día de la semana (0, lunes): cada vuelta del disco es una semana
    const desfase = (fechaDeDia(anio, 0).getUTCDay() + 6) % 7;
    const finde = minutos.reduce((suma, m, d) => ((d + desfase) % 7 >= 4 ? suma + m : suma), 0);

    return {
        anio,
        dias,
        ultimo,
        desfase,
        desde: primera && primera.dia > HUECO_AL_PRINCIPIO ? Math.max(0, primera.dia - ((primera.dia + desfase) % 7)) : 0,
        minutos,
        // Lo que cuenta como «mucha música»: el noveno mejor día, para que uno solo no aplaste a los demás
        tope: Math.max(1, orden[8] || orden[0]),
        deDia,
        colores: deDia.map((d) => (d ? colorDe.get(d.cancion.claveArtista) ?? -1 : -1)),
        total,
        diasConMusica: conMusica.length,
        canciones: rankingCanciones,
        artistas: rankingArtistas,
        primera,
        atracon: rankingCanciones[0] ? deMasAMenos(rankingCanciones[0].dias)[0] : null,
        meses,
        carrera: carreraDe(rankingArtistas.slice(0, 5), meses),
        horas,
        deHora: porHora.map(masPuesta),
        horaTop: horas.reduce((mejor, m, h) => (m > horas[mejor] ? h : mejor), 0),
        record: {
            dia: diaRecord,
            minutos: minutos[diaRecord],
            escuchas: filas.filter((f) => f.dia === diaRecord).map((f) => ({ hora: f.hora, minuto: f.minuto, cancion: canciones.get(f.clave) })),
        },
        // Cuánto suena de noche (de 19 a 6), cuánto son las cinco de siempre y cuánto cae de viernes a domingo
        ejes: {
            noche: porciento(horas.reduce((suma, m, h) => (h >= 19 || h < 6 ? suma + m : suma), 0), total),
            fiel: porciento(rankingCanciones.slice(0, 5).reduce((suma, c) => suma + c.escuchas, 0), filas.length),
            finde: porciento(finde, total),
        },
    };
}

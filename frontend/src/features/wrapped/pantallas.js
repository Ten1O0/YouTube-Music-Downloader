/**
 * Las pantallas de «Tu año en un disco» (plan 35). Cada una es un sitio del
 * mismo disco: la cámara va de uno a otro y encima se cuenta algo.
 *
 * Una pantalla es `{ fondo, tinta, html(g), camara(g, hueco), montar(g), tocar(g) }`:
 * - `g` es la escena de historia.js (los surcos, el idioma, las medidas…);
 * - `hueco` es el sitio que dejan los textos, medido ya en la pantalla. El disco
 *   se coloca ahí, sea cual sea el móvil; tumbado o en un ordenador, a la derecha.
 * - `tocar` devuelve true si el toque era suyo y no hay que pasar de pantalla.
 */

import { html } from '../../core/html.js';
import { ANIMALES, CORTES, animalDe, dibujoDe, enEje } from './animales.js';
import { diaEnPunto, giroPara, NEGRO } from './disco.js';
import { encajarTitular, titular } from './letras.js';
import { fechaDeDia } from './surcos.js';
import { conMayuscula } from './textos.js';

/** Los fondos entre los que se elige para compartir: [fondo, tinta]. */
export const TONOS = [['#FFC421', NEGRO], ['#2746E8', '#fff'], ['#FF8FB8', NEGRO], ['#8FE3C4', NEGRO], ['#E8341F', '#fff']];
const SEGUNDOS_GRABANDO = 2.6;
const PARADAS_DEL_DIA = 12;
/** Lo que ocupa «Mantén pulsado» por debajo de la etiqueta del disco, con su aire (anio.css, .anio-graba span). */
const PIE_DEL_BOTON = 62;

/** Una barra en un nombre partiría el titular. */
const sinBarras = (s) => String(s ?? '').replace(/\s*\|\s*/g, ' ');
/** Un nombre corto, una palabra por línea: llena más. */
const enLineas = (nombre) => {
    const palabras = sinBarras(nombre).split(/\s+/);
    return palabras.length <= 3 && palabras.every((p) => p.length > 2) ? palabras.join('|') : palabras.join(' ');
};

/** El titular de lo que se comparte, también en la imagen. Un nombre largo baja a otra línea. */
export function titularFinal(h, s) {
    const nombre = s.artistas[0]?.artista;
    if (!nombre) return h.t('final_sin', { anio: s.anio });
    const limpio = sinBarras(nombre);
    return h.t('final_titular', { anio: s.anio, artista: limpio.length > 16 ? limpio.replace(/ (?=\S+( \S+)?$)/, '|') : limpio });
}

/** Las pantallas que tienen algo que contar, en orden. Pura. */
export function pantallasDe(s) {
    const [c1] = s.canciones;
    const sale = {
        cancion: Boolean(c1?.cancion) && c1.escuchas > 1,
        artista: Boolean(s.artistas[0]),
        carrera: Boolean(s.carrera),
        primera: Boolean(s.primera?.cancion.cancion),
        record: s.record.escuchas.length >= 5,
    };
    return ['abre', 'tiempo', 'primera', 'cancion', 'artista', 'carrera', 'horas', 'record', 'animal', 'final']
        .filter((id) => sale[id] ?? true);
}

/** Las tres del reto, o null si no hay reto posible: con un empate, dos serían la buena. Pura. */
export function opcionesDelReto(s) {
    const [a, b, c] = s.canciones;
    if (!c?.cancion || !b.cancion || a.escuchas === b.escuchas) return null;
    const resto = [b, c];
    resto.splice(a.escuchas % 3, 0, a);
    return resto;
}

/** Disco grande que asoma, con `dia` arriba (o a la izquierda, apaisado). */
const deCerca = (dia) => (g, { y0 }) => {
    const R = g.apaisado ? g.alto * 1.25 : g.ancho * 2.1;
    return g.apaisado
        ? { x: g.ancho * 0.52 + R, y: g.alto / 2, R, giro: giroPara(g.s, dia(g.s), Math.PI) }
        : { x: g.ancho / 2, y: y0 + 22 + R, R, giro: giroPara(g.s, dia(g.s)) };
};
const alLado = (g, ancho = 0.22, alto = 0.42) => ({ x: g.ancho * 0.75, y: g.alto / 2, R: Math.min(g.ancho * ancho, g.alto * alto) });
/** Asomando por debajo de los textos. */
const debajo = (R) => (g, { y0 }) => (g.apaisado ? alLado(g, 0.27, 0.5) : { x: g.ancho / 2, y: y0 + 22 + g.ancho * R, R: g.ancho * R });
/** Entero, entre los textos de arriba y los de abajo. */
const enMedio = (x, R) => (g, { y0, y1 }) => {
    if (g.apaisado) return alLado(g, 0.24, 0.45);
    return { x: g.ancho * x, y: (y0 + y1) / 2, R: Math.min(g.ancho * R, (y1 - y0) / 2 - 12) };
};

const fila = (g, cancion, lado, texto) => html`<div class="anio-fila">${g.portada(cancion, lado)}<p>${texto}</p></div>`;

const abre = {
    fondo: '#FFC421', tinta: NEGRO,
    html: (g) => html`<div class="anio-texto">
        ${titular(g.h.t(g.s.ultimo < g.s.dias - 31 ? 'abre_medias' : 'abre_hecho', { anio: g.s.anio }), g.alto * (g.apaisado ? 0.62 : 0.31))}
        <p id="anioDia">${g.h.t('abre_texto')}</p></div>
        <button type="button" class="anio-graba"><b></b><span>${g.h.t('abre_boton')}</span></button>`,
    // El centro, con el botón y su «Mantén pulsado» debajo, cabe siempre: si falta alto, el disco encoge
    camara: (g, hueco) => (g.apaisado ? alLado(g, 0.24, 0.45)
        : debajo(Math.min(0.76, Math.max(0.4, (g.alto - hueco.y0 - 22 - PIE_DEL_BOTON) / 1.27 / g.ancho)))(g, hueco)),
    montar(g) {
        const boton = g.q('.anio-graba');
        const texto = g.q('#anioDia');
        const total = g.s.ultimo + 1;
        let grabando = false;
        let hecho = g.s.desde;
        g.hasta = hecho;
        const poner = (si) => { grabando = si; g.gira = si ? 5 : 0.12; };
        const acabar = () => {
            if (hecho >= total && g.cuadro === null) return;
            hecho = g.hasta = total;
            g.cuadro = null;
            g.grabando = false;
            g.gira = 0.12;
            boton.classList.add('hidden');
            texto.textContent = g.h.t('abre_listo');
            globalThis.navigator?.vibrate?.(30);
            g.luego(() => g.avanzar(), 1500);
        };
        boton.addEventListener('pointerdown', () => poner(true));
        for (const fin of ['pointerup', 'pointerleave', 'pointercancel']) boton.addEventListener(fin, () => poner(false));
        // Con el teclado o un lector de pantalla no se puede mantener pulsado: vale con activarlo
        boton.addEventListener('click', (ev) => { if (ev.detail === 0) acabar(); });
        g.cuadro = (dt) => {
            if (!grabando) return;
            hecho = Math.min(total, hecho + (dt * (total - g.s.desde)) / SEGUNDOS_GRABANDO);
            g.hasta = hecho;
            texto.textContent = g.h.fechaLarga(fechaDeDia(g.s.anio, Math.min(g.s.ultimo, Math.floor(hecho))));
            if (hecho >= total) acabar();
        };
        g.grabando = true;
        g.colocado = (c) => {
            boton.style.left = `${c.x}px`;
            boton.style.top = `${c.y}px`;
            boton.style.setProperty('--r', `${c.R}px`);
        };
        g.avisado = false;
    },
    // El primer toque fuera del botón lo señala; el segundo pasa, por si no se puede mantener pulsado
    tocar(g) {
        if (g.cuadro === null || g.avisado) return false;
        g.avisado = true;
        g.q('.anio-graba').classList.add('mira');
        return true;
    },
};

const tiempo = {
    fondo: '#2746E8', tinta: '#fff',
    resalta: (s) => (s.total >= 1440 ? new Set(Array.from({ length: Math.floor(s.total / 1440) + 1 }, (_, i) => s.desde + i)) : null),
    html(g) {
        const { h, s } = g;
        const partes = h.rato(s.total);
        const dias = Math.floor(s.total / 1440);
        return html`<div class="anio-texto entra">
            ${titular(partes.length > 1 ? h.t('tiempo_titular', { a: partes[0], b: partes[1] }) : partes[0].replace(/ /g, '|'), g.alto * (g.apaisado ? 0.42 : 0.24))}
            <p>${h.t('tiempo_texto')}</p>
            <p>${dias >= 1 ? h.t('tiempo_tiron', { fecha: h.fecha(fechaDeDia(s.anio, dias)) }) : h.t('tiempo_grueso')}
            ${g.resumen.racha?.dias >= 7 ? h.t('tiempo_racha', { dias: h.unidad(g.resumen.racha.dias, 'day') }) : ''}</p></div>
            <p class="anio-seguir">${h.t('seguir')}</p>`;
    },
    camara: (g, { y0 }) => (g.apaisado ? alLado(g) : enMedio(0.5, 0.45)(g, { y0: y0 + 8, y1: g.alto - 44 })),
};

const primera = {
    fondo: '#E8341F', tinta: '#fff',
    resalta: (s) => new Set([s.primera.dia]),
    html(g) {
        const { h, s: { primera: p, anio } } = g;
        const nada = p.dia === 0;
        const edad = p.hora ? h.unidad(p.hora, 'hour') : h.unidad(p.minuto, 'minute');
        return html`<div class="anio-texto entra">
            <p>${nada ? h.t('primera_edad', { tiempo: edad }) : h.t('primera_fecha', { fecha: h.fecha(fechaDeDia(anio, p.dia)) })}</p>
            ${titular(h.t(nada ? 'primera_ya' : 'primera_empieza'), g.alto * (g.apaisado ? 0.4 : 0.26))}
            ${fila(g, p.cancion, 'grande', html`<b class="anio-cancion">${p.cancion.cancion}</b>${p.cancion.artista}`)}</div>`;
    },
    camara: deCerca((s) => s.primera.dia),
    montar: (g) => g.sonar(g.s.primera.cancion),
};

const cancion = {
    fondo: '#FF8FB8', tinta: NEGRO,
    resalta: (s, g) => (g.resuelto ? new Set(s.canciones[0].dias.keys()) : null),
    html(g) {
        const { h, s } = g;
        const [c] = s.canciones;
        const opciones = g.resuelto ? null : opcionesDelReto(s);
        if (opciones) {
            return html`<div class="anio-texto">${titular(h.t('reto_titular'), g.alto * (g.apaisado ? 0.42 : 0.2))}<p>${h.t('reto_texto')}</p></div>
                <div class="anio-juego anio-reto">${opciones.map((o) => html`<button type="button" class="anio-opcion" data-puesto="${s.canciones.indexOf(o)}">
                    ${g.portada(o, 'media')}<span>${o.cancion}<small>${o.artista}</small></span></button>`)}</div>`;
        }
        g.resuelto = true;
        const [dia, veces] = s.atracon;
        return html`<div class="anio-texto entra">
            ${fila(g, c, 'media', c.artista ? h.rico('cancion_de', { anio: s.anio, artista: c.artista }) : h.t('cancion_sin', { anio: s.anio }))}
            ${titular(sinBarras(c.cancion), g.alto * (g.apaisado ? 0.42 : 0.34))}
            <p>${c.dias.size > 1 ? h.t('cancion_veces', { veces: c.escuchas, dias: c.dias.size }) : h.t('cancion_un_dia', { veces: c.escuchas })}
            ${veces > 2 && c.dias.size > 1 ? h.t('cancion_atracon', { fecha: h.fecha(fechaDeDia(s.anio, dia)), veces }) : ''}</p></div>`;
    },
    camara(g, hueco) {
        if (g.resuelto) return debajo(0.72)(g, hueco);
        // En el reto, el disco espera debajo
        return g.apaisado ? { x: g.ancho * 0.75, y: g.alto * 1.5, R: g.alto * 0.62 } : { x: g.ancho / 2, y: g.alto * 1.1, R: g.ancho * 0.7 };
    },
    montar(g) {
        if (g.resuelto) { g.sonar(g.s.canciones[0]); return; }
        for (const boton of g.todos('.anio-opcion')) {
            boton.addEventListener('click', () => {
                const puesto = Number(boton.dataset.puesto);
                if (puesto === 0) {
                    g.resuelto = true;
                    globalThis.navigator?.vibrate?.(40);
                    g.repintar();
                    return;
                }
                boton.classList.remove('falla');
                void boton.offsetWidth;   // para que la sacudida se repita
                boton.classList.add('falla');
                boton.querySelector('small').textContent = g.h.t('reto_casi', { puesto: puesto + 1, veces: g.s.canciones[puesto].escuchas });
            });
        }
    },
    tocar: (g) => !g.resuelto,
};

const artista = {
    fondo: '#8FE3C4', tinta: NEGRO,
    resalta: (s) => s.artistas[0].dias,
    html(g) {
        const { h, s } = g;
        const [a] = s.artistas;
        const mejor = a.porMes.indexOf(Math.max(...a.porMes));
        return html`<div class="anio-columna"><div class="anio-texto entra"><p>${h.t('artista_entrada')}</p>${titular(enLineas(a.artista), g.alto * (g.apaisado ? 0.42 : 0.25))}</div>
            <div class="anio-pie entra"><p>${h.rico('artista_dias', { dias: a.dias.size, total: s.diasConMusica })}</p>
            ${s.meses.length > 1 ? html`<p>${h.rico('artista_mes', { mes: h.mes(mejor) })}</p>` : ''}</div></div>`;
    },
    camara: enMedio(0.98, 0.62),
};

const carrera = {
    fondo: '#FF7A3D', tinta: NEGRO,
    html(g) {
        const { artistas, lider } = g.s.carrera;
        const igual = lider.every((l) => l === lider[0]);
        return html`<div class="anio-texto">${titular(g.h.t(igual ? 'carrera_igual' : 'carrera_cambia'), g.alto * (g.apaisado ? 0.42 : 0.15))}<p id="anioMes"></p></div>
            <div class="anio-juego anio-carrera"><div class="anio-calles">${artistas.map((a) => html`<div class="anio-calle"><i></i>${g.portada(a.cancion, 'chica')}<b>${a.artista}</b></div>`)}</div>
            <input type="range" min="0" max="${lider.length - 1}" step="1" value="0" aria-label="${g.h.t('mes')}"></div>`;
    },
    camara: (g) => ({ x: g.ancho / 2, y: g.alto + g.ancho * 0.6, R: g.ancho * 0.5 }),
    montar(g) {
        const { artistas, meses, acumulado, lider } = g.s.carrera;
        const { h } = g;
        const mando = g.q('input');
        const calles = g.todos('.anio-calle');
        const ultimo = meses.length - 1;
        const cuenta = (i) => {
            if (i < ultimo) return h.rico('carrera_mes', { mes: h.mes(meses[i]), artista: artistas[lider[i]].artista });
            const relevo = lider.map((l) => l !== lider[ultimo]).lastIndexOf(true);
            if (relevo < 0) return h.rico('carrera_siempre', { artista: artistas[lider[0]].artista });
            return h.rico('carrera_relevo', {
                mes1: h.mes(meses[relevo]), uno: artistas[lider[relevo]].artista, mes2: h.mes(meses[relevo + 1]), otro: artistas[lider[ultimo]].artista,
            });
        };
        const ver = (i) => {
            mando.value = i;
            const maximo = Math.max(1, ...acumulado.map((a) => a[i]));
            const orden = artistas.map((_, k) => k).sort((a, b) => acumulado[b][i] - acumulado[a][i]);
            calles.forEach((calle, k) => {
                const parte = acumulado[k][i] / maximo;
                calle.style.transform = `translateY(${orden.indexOf(k) * 100}%)`;
                calle.style.setProperty('--parte', `${Math.max(17, parte * 100)}%`);
                calle.classList.toggle('dentro', parte > 0.62);
            });
            g.q('#anioMes').innerHTML = cuenta(i).toString();
        };
        mando.addEventListener('input', () => { g.cuadro = null; ver(Number(mando.value)); });
        if (g.quieto) { ver(ultimo); return; }
        let mes = 0;
        let llevo = 0;
        ver(0);
        g.cuadro = (dt) => {
            llevo += dt;
            if (llevo < 0.75) return;
            llevo = 0;
            ver(++mes);
            if (mes >= ultimo) g.cuadro = null;
        };
    },
};

/** El color del cielo a una hora: [fondo, tinta]. */
const cielo = (h) => (h < 6 ? ['#1B2366', '#fff'] : h < 9 ? ['#FF9E7A', NEGRO] : h < 18 ? ['#6EC6FF', NEGRO] : h < 21 ? ['#FF6A4D', NEGRO] : ['#1B2366', '#fff']);

const horas = {
    fondo: '#1B2366', tinta: '#fff',
    html(g) {
        const maximo = Math.max(...g.s.horas, 1);
        return html`<div class="anio-texto">${titular('', g.alto * (g.apaisado ? 0.36 : 0.17), 'anioHora')}<p id="anioSuena"></p></div>
            <div class="anio-juego anio-cielo" role="slider" tabindex="0" aria-label="${g.h.t('horas_aria')}" aria-valuemin="0" aria-valuemax="23">
            ${g.s.horas.map((m) => html`<i style="height:${Math.round(8 + (m / maximo) * 78)}%"></i>`)}</div>`;
    },
    camara: (g) => g.sol ?? { x: g.ancho / 2, y: g.alto * 0.4, R: g.ancho * 0.15 },
    montar(g) {
        const { s, h } = g;
        const ventanas = g.q('.anio-cielo');
        const nodo = g.q('#anioHora');
        let actual = s.horaTop;
        const ver = (hora) => {
            actual = hora;
            g.poner(...cielo(hora));
            ventanas.setAttribute('aria-valuenow', hora);
            ventanas.setAttribute('aria-valuetext', h.hora(hora));
            [...ventanas.children].forEach((v, i) => v.classList.toggle('on', i === hora));
            // El disco es el sol, y de noche la luna: sale, sube y se pone
            const altura = Math.sin((Math.PI * ((hora + 18) % 12)) / 12);
            const R = Math.min(g.ancho * (g.apaisado ? 0.08 : 0.15), g.alto * 0.14);
            const [x0, ancho] = g.apaisado ? [0.56, 0.36] : [0.2, 0.6];
            const { top } = g.caja('.anio-cielo');
            g.sol = { x: g.ancho * (x0 + (ancho * hora) / 23), y: top - R * 0.35 - altura * (g.apaisado ? g.alto * 0.12 : g.alto * 0.1), R };
            Object.assign(g.meta, g.sol);
            nodo.dataset.titular = hora === s.horaTop ? h.t('horas_tuya', { hora: h.hora(hora) }) : h.t('horas_otra', { hora: h.hora(hora), fin: h.hora((hora + 1) % 24) });
            encajarTitular(nodo);
            const suena = s.deHora[hora]?.cancion.cancion;
            g.q('#anioSuena').innerHTML = (suena ? h.rico(hora === s.horaTop ? 'horas_top' : 'horas_suena', { cancion: suena }) : html`${h.t('horas_nada')}`).toString();
        };
        const donde = (ev) => {
            const r = ventanas.getBoundingClientRect();
            ver(Math.max(0, Math.min(23, Math.floor(((ev.clientX - r.left) / r.width) * 24))));
        };
        ventanas.addEventListener('pointerdown', (ev) => { ventanas.setPointerCapture?.(ev.pointerId); donde(ev); });
        ventanas.addEventListener('pointermove', (ev) => { if (ev.buttons) donde(ev); });
        ventanas.addEventListener('keydown', (ev) => {
            const paso = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
            if (!paso) return;
            ev.stopPropagation();
            ver((actual + paso + 24) % 24);
        });
        ver(actual);
    },
};

const record = {
    fondo: '#B9A7FF', tinta: NEGRO,
    resalta: (s) => new Set([s.record.dia]),
    html(g) {
        const { h, s: { record: r, anio } } = g;
        const fecha = fechaDeDia(anio, r.dia);
        const cada = Math.max(1, Math.ceil(r.escuchas.length / PARADAS_DEL_DIA));
        const paradas = r.escuchas.filter((_, i) => i % cada === 0 || i === r.escuchas.length - 1);
        const hora = (e) => h.hora(e.hora, e.minuto);
        return html`<div class="anio-texto entra">${titular(`${h.semana(fecha)}|${h.fecha(fecha)}`, g.alto * (g.apaisado ? 0.42 : 0.17))}
            <p>${h.t('record_texto', { inicio: hora(r.escuchas[0]), fin: hora(r.escuchas.at(-1)), n: r.escuchas.length, tiempo: h.unir(h.rato(r.minutos)) })}</p></div>
            <div class="anio-juego anio-dia">${paradas.map((e) => html`<div>${g.portada(e.cancion, 'dia')}<b>${hora(e)}</b>${e.cancion.cancion}</div>`)}</div>`;
    },
    camara: deCerca((s) => s.record.dia),
};

const animal = {
    html(g) {
        const { h, s: { ejes } } = g;
        const lados = [['eje_dia', 'eje_noche', 'noche'], ['eje_nuevo', 'eje_tuyas', 'fiel'], ['eje_semana', 'eje_finde', 'finde']];
        return html`<div class="anio-pie entra">${titular(h.t(animalDe(ejes)), g.alto * (g.apaisado ? 0.28 : 0.16))}
            <div class="anio-ejes">${lados.map(([uno, otro, eje]) => html`<div><span>${h.t(uno)}</span><span>${h.t(otro)}</span><i style="--v:${Math.round(enEje(ejes[eje], CORTES[eje]))}"></i></div>`)}</div>
            <p class="menor">${conMayuscula(h.t('animal_texto', { noche: h.porciento(ejes.noche), fiel: h.porciento(ejes.fiel) }))}</p></div>`;
    },
    camara(g, { y1 }) {
        const cual = animalDe(g.s.ejes);
        const { dx, r } = ANIMALES[cual].ojos;
        const sitio = g.apaisado ? { x: g.ancho * 0.75, y: g.alto * 0.47, escala: Math.min(g.ancho * 0.2, g.alto * 0.42) / 178 }
            : { x: g.ancho / 2, y: y1 * 0.56, escala: Math.min(g.ancho / 420, (y1 * 0.44) / 175) };
        g.figura(dibujoDe(cual, sitio));
        g.ojos = { ...sitio, dx: dx * sitio.escala, R: r * sitio.escala };
        return { x: sitio.x, y: sitio.y, R: g.ojos.R };
    },
    // En vertical se escribe sobre el cuerpo, que es oscuro; en apaisado, sobre el fondo
    montar(g) {
        const { fondo, clara } = ANIMALES[animalDe(g.s.ejes)];
        g.poner(fondo, g.apaisado && clara ? NEGRO : '#fff');
    },
};

const final = {
    fondo: '#FFC421', tinta: NEGRO,
    html(g) {
        const { h, s } = g;
        const [c] = s.canciones;
        return html`<div class="anio-texto anio-surco"><p id="anioDia" aria-live="polite">${h.t('final_toca')}</p></div>
            <div class="anio-pie">${titular(titularFinal(h, s), g.alto * (g.apaisado ? 0.4 : 0.17))}
            <p>${c?.cancion ? html`<b>${c.cancion}</b><br>` : ''}${h.t('final_tiempo', { tiempo: h.unir(h.rato(s.total)) })}</p>
            <div class="anio-tonos">${TONOS.map(([fondo], i) => html`<button type="button" data-tono="${i}" aria-label="${h.t('color', { n: i + 1 })}" style="--c:${fondo}"></button>`)}</div>
            <div class="anio-botones"><button type="button" class="anio-boton" data-hacer="imagen">${h.t('compartir')}</button>
            ${g.hayVideo ? html`<button type="button" class="anio-boton segundo" data-hacer="video">${h.t('video')}</button>` : ''}</div></div>`;
    },
    camara: (g, hueco) => (g.apaisado ? { x: g.ancho * 0.75, y: g.alto * 0.56, R: Math.min(g.ancho * 0.23, g.alto * 0.4) } : enMedio(0.5, 0.43)(g, hueco)),
    montar(g) {
        const { s, h } = g;
        const elegir = (i) => {
            g.tono = i;
            g.poner(...TONOS[i]);
            g.todos('[data-tono]').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
        };
        elegir(g.tono);
        g.todos('[data-tono]').forEach((b) => b.addEventListener('click', () => elegir(Number(b.dataset.tono))));
        g.todos('[data-hacer]').forEach((b) => b.addEventListener('click', () => g.compartir(b)));
        const texto = g.q('#anioDia');
        g.enDisco = (dx, dy) => {
            const d = diaEnPunto(s, { dx, dy, R: g.cam.R, giro: g.cam.giro });
            if (d < 0) return;
            g.gira = 0;
            g.elegido = d;
            const suena = s.deDia[d];
            const queHubo = suena ? (suena.veces > 1 ? h.t('final_veces', { cancion: suena.cancion.cancion, veces: suena.veces }) : suena.cancion.cancion)
                : h.t(d > s.ultimo ? 'final_futuro' : 'final_silencio');
            texto.innerHTML = html`<b>${h.fechaLarga(fechaDeDia(s.anio, d))}</b><br>${queHubo}`.toString();
        };
    },
};

export const PANTALLAS = { abre, tiempo, primera, cancion, artista, carrera, horas, record, animal, final };

/** «Todavía no hay bastante»: lo que falta, con el disco a medio grabar debajo. */
export const POCO = {
    fondo: '#FFC421', tinta: NEGRO,
    html: (g) => html`<div class="anio-texto">${titular(g.h.t('poco_titular'), g.alto * (g.apaisado ? 0.5 : 0.28))}
        <p>${g.resumen.faltan.minutos ? g.h.t('poco_tiempo', { tiempo: g.h.unir(g.h.rato(g.resumen.faltan.minutos)) }) : ''}
        ${g.resumen.faltan.escuchas ? g.h.t('poco_canciones', { n: g.resumen.faltan.escuchas }) : ''}</p></div>`,
    camara: debajo(0.6),
    tocar: () => true,
};

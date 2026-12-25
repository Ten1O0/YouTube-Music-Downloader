/**
 * Los textos de la historia del año (plan 35), aparte de los de la app: solo se
 * cargan al abrirla, y solo en el idioma que toca. Las cantidades, las fechas y
 * las horas las escribe `Intl`, que sabe de plurales en los seis.
 */

import { html } from '../../core/html.js';
import ES from './textos/es.js';

const TEXTOS_ANIO = {
    en: () => import('./textos/en.js'), fr: () => import('./textos/fr.js'), de: () => import('./textos/de.js'),
    pt: () => import('./textos/pt.js'), zh: () => import('./textos/zh.js'),
};

/** La primera letra, en mayúscula. */
export const conMayuscula = (s) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** Cómo se dice todo en un idioma, con su tabla. */
export function hablante(idioma, tabla) {
    const formato = (opciones) => new Intl.DateTimeFormat(idioma, { timeZone: 'UTC', ...opciones });
    const t = (clave, valores = {}) => (tabla[clave] ?? ES[clave]).replace(/\{(\w+)\}/g, (_, k) => String(valores[k] ?? ''));
    const unidad = (n, unit) => new Intl.NumberFormat(idioma, { style: 'unit', unit, unitDisplay: 'long' }).format(n);
    const fecha = (d) => formato({ day: 'numeric', month: 'long' }).format(d);
    const semana = (d) => conMayuscula(formato({ weekday: 'long' }).format(d));
    return {
        idioma,
        t,
        unidad,
        fecha,
        semana,
        /** Como `t`, pero con los datos en negrita y escapados: sale HTML. */
        rico: (clave, valores = {}) => html`${(tabla[clave] ?? ES[clave]).split(/(\{\w+\})/).map((trozo) => {
            const dato = /^\{(\w+)\}$/.exec(trozo);
            return dato ? html`<b>${valores[dato[1]]}</b>` : trozo;
        })}`,
        porciento: (n) => new Intl.NumberFormat(idioma, { style: 'percent', maximumFractionDigits: 0 }).format(n / 100),
        mes: (m) => formato({ month: 'long' }).format(new Date(Date.UTC(2026, m, 1))),
        hora: (h, m = 0) => formato({ hour: 'numeric', minute: '2-digit' }).format(new Date(Date.UTC(2026, 0, 1, h, m))),
        fechaLarga: (d) => conMayuscula(formato({ weekday: 'long', day: 'numeric', month: 'long' }).format(d)),
        /** Un rato en palabras, con dos unidades como mucho: [«7 días», «3 horas»]. */
        rato(minutos) {
            const total = Math.round(minutos);
            const [d, h, m] = [Math.floor(total / 1440), Math.floor((total % 1440) / 60), total % 60];
            const partes = d ? [[d, 'day'], [h, 'hour']] : [[h, 'hour'], [m, 'minute']];
            const dichas = partes.filter(([n]) => n > 0).map(([n, u]) => unidad(n, u));
            return dichas.length ? dichas : [unidad(0, 'minute')];
        },
        unir: (partes) => (partes.length > 1 ? t('union', { a: partes[0], b: partes[1] }) : partes[0]),
    };
}

/** El hablante de un idioma. Si sus textos no llegan (sin conexión), en español. */
export async function cargarTextosAnio(idioma) {
    if (idioma === 'es' || !TEXTOS_ANIO[idioma]) return hablante('es', ES);
    try {
        return hablante(idioma, (await TEXTOS_ANIO[idioma]()).default);
    } catch (err) {
        console.warn('[Resumen] sin textos en', idioma, err.message);
        return hablante('es', ES);
    }
}

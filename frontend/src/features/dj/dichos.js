/**
 * Que el DJ no se repita (plan 32): de cada cosa que dice hay varias formas, y no
 * vuelve a una hasta haber usado las demás, tampoco otro día.
 *
 * La primera de cada una está en textos-dj.js y vale siempre; el resto se carga
 * aparte, solo en el idioma que toca (dichos/). Si no llegan, dice la primera.
 */

import { i18n } from '../../i18n/language-manager.js';
import { TEXTOS_DJ } from './textos-dj.js';

const CLAVE = 'dj_dichas';
const ARCHIVOS = {
    es: () => import('./dichos/es.js'), en: () => import('./dichos/en.js'), fr: () => import('./dichos/fr.js'),
    de: () => import('./dichos/de.js'), pt: () => import('./dichos/pt.js'), zh: () => import('./dichos/zh.js'),
};
const mas = {};

/** Trae las del idioma de ahora. Nunca falla. */
export async function cargarDichos(idioma = i18n.currentLang) {
    try {
        mas[idioma] ??= (await ARCHIVOS[idioma]()).default;
    } catch (err) {
        console.warn('[DJ] sin más frases:', err.message);
    }
}

/**
 * Una de `n` que no se haya usado; con todas usadas, se empieza otra vez, sin
 * repetir la última. Devuelve { i, usadas }. Pura.
 */
export function sacar(n, usadas = [], azar = Math.random) {
    let ya = usadas.filter((i) => Number.isInteger(i) && i >= 0 && i < n);
    if (ya.length >= n) ya = n > 1 ? ya.slice(-1) : [];
    const libres = Array.from({ length: n }, (_, i) => i).filter((i) => !ya.includes(i));
    const i = libres[Math.floor(azar() * libres.length)];
    return { i, usadas: [...ya, i] };
}

function leerDichas() {
    try {
        const v = JSON.parse(localStorage.getItem(CLAVE));
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch {
        return {};
    }
}

/** Lo que ya le ha tocado a cada cosa: se pinta muchas veces, y dice siempre lo mismo. */
const elegidas = new WeakMap();

/**
 * Cómo se dice `clave` para `de` (un estilo, un consejo). `tambien`: otra clave
 * cuyas frases también valen (el saludo de esta hora).
 */
export function comoSeDice(de, clave, valores = {}, tambien = '') {
    const idioma = i18n.currentLang;
    const extra = mas[idioma];
    const formas = [(TEXTOS_DJ[idioma] ?? TEXTOS_DJ.es)[clave], ...(extra?.[clave] ?? []), ...(extra?.[tambien] ?? [])];
    if (!elegidas.has(de)) elegidas.set(de, new Map());
    const suyas = elegidas.get(de);
    const cual = `${idioma}.${clave}`;
    if (!suyas.has(cual) && formas.length > 1) {
        const dichas = leerDichas();
        const nombre = tambien || clave;
        const { i, usadas } = sacar(formas.length, Array.isArray(dichas[nombre]) ? dichas[nombre] : []);
        try { localStorage.setItem(CLAVE, JSON.stringify({ ...dichas, [nombre]: usadas })); } catch { /* sin sitio: puede repetirse */ }
        suyas.set(cual, i);
    }
    const forma = formas[suyas.get(cual) ?? 0] ?? formas[0];
    return forma.replace(/\{(\w+)\}/g, (_, k) => String(valores[k] ?? ''));
}

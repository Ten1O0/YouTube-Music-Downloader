/**
 * El nombre de cada estilo y lo que el DJ dice de él (plan 32), en la pantalla,
 * en la tarjeta del Inicio y de viva voz (locutor.js). Siempre algo que es verdad.
 */

import { auth } from '../auth.js';
import { claveArtista } from '../radio/pick.js';
import { comoSeDice } from './dichos.js';
import { textoDj } from './textos-dj.js';

const enMayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** El nombre del estilo. */
export function tituloDeBloque(b) {
    if (!b) return textoDj('dj');
    if (['busqueda', 'tuyasDe', 'tuyasSin'].includes(b.tipo)) return enMayuscula(b.dato.texto);
    if (b.tipo === 'cancion') return b.dato.cancion;
    if (b.tipo === 'tuyas') return b.dato.lista || textoDj(`t_${b.dato.fuente}`);
    return textoDj(b.tipo === 'hora' ? `t_${b.dato.tramo}` : `t_${b.tipo}`, b.dato);
}

/** El nombre de pila, para saludar. Un correo o algo sin letras no es un nombre. */
export function nombreDePila(nombre) {
    const primero = String(nombre ?? '').trim().split(/\s+/)[0];
    return /^\p{L}[\p{L}\p{M}'’-]{0,19}$/u.test(primero) ? primero : '';
}

function saludo(b) {
    const nombre = auth.isLoggedIn() ? nombreDePila(auth.user?.name) : '';
    return comoSeDice(b, 'd_saludo', { nombre: nombre && textoDj('trasSaludo', { nombre }) }, `d_saludo_${b.saludo}`);
}

/** Lo que va antes: el saludo al encender, o por qué se cambia. */
function entrada(b) {
    if (b.saludo) return saludo(b);
    if (b.porSaltos) return comoSeDice(b, 'saltos');
    return b.porBoton ? comoSeDice(b, 'd_boton') : '';
}

function loQueEs(b) {
    if (b.tipo.startsWith('tuyas')) return comoSeDice(b, `d_${b.tipo}`, { ...b.dato, donde: textoDj(`de_${b.dato.fuente}`, b.dato) });
    if (b.tipo !== 'artista') return comoSeDice(b, `d_${b.tipo}`, b.dato);
    // Sin nadie más en el bloque (ni por llegar), no se promete gente parecida
    const solo = !b.porLlegar && b.canciones.every((s) => claveArtista(s) === b.dato.clave);
    return comoSeDice(b, solo ? 'd_artistaSolo' : b.dato.semana >= 2 ? 'd_artistaSemana' : 'd_artista', b.dato);
}

/** Lo que el DJ dice de él, en dos partes: lo de antes (el saludo, por qué se cambia) y lo que es. */
export const partesDeBloque = (b) => (b ? [entrada(b), loQueEs(b)] : ['', textoDj('presenta')]);
export const fraseDeBloque = (b) => partesDeBloque(b).filter(Boolean).join(' ');

/** Para decirlo en voz alta: sin la pantalla delante, el nombre del estilo va también, salvo que la frase ya lo diga. */
export function dichoDeBloque(b) {
    const titulo = tituloDeBloque(b);
    const frase = loQueEs(b);
    const yaLoDice = b.tipo === 'busqueda' || frase.includes(titulo) || (b.tipo === 'artista' && frase.includes(b.dato.artista));
    return [entrada(b), !yaLoDice && `${titulo}.`, frase].filter(Boolean).join(' ');
}

/** El consejo de descargar: `{ clave }`, uno nuevo cada vez que toca. */
export const fraseDeConsejo = (consejo) => comoSeDice(consejo, consejo.clave);

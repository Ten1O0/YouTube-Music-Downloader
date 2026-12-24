/**
 * Las peticiones de un toque al DJ (plan 32), en su pantalla y en la tarjeta del
 * Inicio. Al motor le llega cada una como un texto en castellano, que entiende
 * igual en cualquier idioma: es el mismo camino que lo escrito.
 */

import { html } from '../../core/html.js';
import { textoDj } from './textos-dj.js';

export const PETICIONES = { tranquilo: 'algo más tranquilo', cana: 'con más caña', descubrir: 'algo nuevo', favoritas: 'mis favoritas', soloMias: 'solo las mías' };

export const chipsDelDj = () => html`${Object.keys(PETICIONES).map((k) => html`<button type="button" class="dj-chip" data-pedir="${k}">${textoDj(`chip_${k}`)}</button>`)}`;

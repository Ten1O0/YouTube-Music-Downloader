/**
 * El logo del DJ (plan 37): un disco con forma de bocadillo, el disco que habla.
 * Va donde está el DJ y sobre la carátula de lo que pone él. A 14 px se
 * reconoce por la silueta; en grande, en su página, lo dibuja portada.js.
 */

import { html } from '../../core/html.js';

/** La silueta, sin el agujero ni el brillo: en una caja de 24 × 24, con el centro en (12.4, 11.3). */
export const SILUETA_DJ = 'M8.92 19.92A9.3 9.3 0 1 0 3.66 14.48L2.5 20.2a1.3 1.3 0 0 0 1.5 1.5Z';

export const LOGO_DJ = html`<svg class="logo-dj" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${SILUETA_DJ}M12.4 8.7a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2ZM13.76 4.89A6.550000000000001 6.550000000000001 0 0 1 18.81 9.94L17.54 10.21A5.25 5.25 0 0 0 13.49 6.16Z"/></svg>`;

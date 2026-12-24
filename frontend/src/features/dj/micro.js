/** Lo del micrófono que también usa la tarjeta del Inicio, sin cargar el resto (plan 32, fase 3). */

import { seguro } from '../../core/html.js';

export const SVG_MICRO = seguro('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3"/></svg>');

/** Si este navegador puede grabar. Si no, el botón no sale y se escribe. */
export const puedeOir = () => Boolean(globalThis.navigator?.mediaDevices?.getUserMedia && globalThis.MediaRecorder && globalThis.AudioContext);

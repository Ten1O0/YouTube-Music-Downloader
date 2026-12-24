/**
 * La app en una pantalla de coche (plan 33): baja y ancha, como una radio con
 * Android o el móvil tumbado en el soporte. Marca <html data-coche> y todo lo
 * que cambia está en pantalla-coche.css; aquí solo va el botón «Más» de la
 * biblioteca, que enseña lo que no hace falta conduciendo.
 *
 * Se carga aparte, solo en esas pantallas: en las demás no pesa nada.
 */

import './pantalla-coche.css';
import { i18n } from '../i18n/language-manager.js';

const PUNTOS = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>';
let vista = null;
let boton = null;

function ponerBoton() {
    if (boton) return;
    vista = document.getElementById('libraryView');
    boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'coche-mas';
    boton.innerHTML = PUNTOS;
    boton.addEventListener('click', () => abrirMas(!vista.hasAttribute('data-mas')));
    document.getElementById('libraryModo').after(boton);
    abrirMas(false);
}

function abrirMas(abierto) {
    vista.toggleAttribute('data-mas', abierto);
    boton.setAttribute('aria-expanded', String(abierto));
    boton.setAttribute('aria-label', i18n.t('pl_more'));
}

/** Al cambiar de vista, la biblioteca vuelve a lo esencial. */
const recoger = () => { if (boton) abrirMas(false); };

let puesto = false;

export function pantallaDeCoche(activa) {
    document.documentElement.toggleAttribute('data-coche', activa);
    if (!activa) { recoger(); return; }
    ponerBoton();
    if (!puesto) document.addEventListener('vista-cambiada', recoger);
    puesto = true;
}

/**
 * La invitación a «Tu año en un disco» (plan 43): la franja de Inicio y la
 * ventana del estreno, las dos con el disco de verdad de quien la abre.
 *
 * Solo se invita a quien tiene algo que ver: con pocas escuchas el resumen se
 * queda en una pantalla de «todavía no», y ahí no se manda a nadie.
 */

import './anio.css';
import './invitacion.css';
import { html } from '../../core/html.js';
import { StorageModule } from '../../core/storage.js';
import { i18n } from '../../i18n/language-manager.js';
import { closeOverlayOrHideModal, modales, NavigationModule } from '../../ui/navigation.js';
import { resumenDelAnio } from './datos.js';
import { pintarDisco } from './disco.js';
import { CLAVE_BANDA, ULTIMO_DIA } from './entrada.js';
import { encajarTitular, FUENTE_ANIO, titular } from './letras.js';
import { cargarTextosAnio } from './textos.js';

const AMARILLO = '#FFC421';
/** El año del diseño nuevo: solo entonces sale la ventana. */
const ESTRENO = 2026;
const VENTANA = 'anioAviso';
const NITIDEZ = 2;
const ENTRE_INTENTOS_MS = 1500;
const INTENTOS = 40;

/** La clave de «ya se ha visto», por año. */
export const claveAvisado = (anio) => `resumen_avisado_${anio}`;

const $ = (id) => document.getElementById(id);

let resumen = null;
let abrirHistoria = null;
let textos = null;
let banda = null;
/** Donde la franja es alta (inicio.css, «A lo ancho»). */
const ANCHA = globalThis.matchMedia?.('(min-width: 1700px)') ?? { matches: false };
/** Los titulares se miden cuando tienen ancho, y otra vez si cambia. */
const medidor = globalThis.ResizeObserver ? new ResizeObserver((cs) => cs.forEach(({ target }) => {
    if (target.closest('.anio-banda')) target.dataset.alto = ANCHA.matches ? 124 : 66;
    encajarTitular(target);
})) : null;

const letraLista = () => Promise.race([
    Promise.all([500, 850].map((peso) => document.fonts?.load(`${peso} 40px Anybody`))).catch(() => {}),
    new Promise((listo) => { setTimeout(listo, 3000); }),
]);

async function hablar() {
    if (textos?.lang !== i18n.currentLang) textos = { lang: i18n.currentLang, h: await cargarTextosAnio(i18n.currentLang) };
    return textos.h;
}

/** El disco, en un lienzo del que se encarga el CSS: girar no lo vuelve a dibujar. */
function dibujarDisco(lienzo, R) {
    lienzo.width = lienzo.height = R * 2 * NITIDEZ;
    const ctx = lienzo.getContext?.('2d');
    if (!ctx) return;
    ctx.scale(NITIDEZ, NITIDEZ);
    pintarDisco(ctx, resumen.surcos, { x: R, y: R, R, etiqueta: AMARILLO, fuente: FUENTE_ANIO });
}

function ajustarTitular(caja) {
    const nodo = caja.querySelector('[data-titular]');
    if (medidor) medidor.observe(nodo); else encajarTitular(nodo);
}

/** La franja, en su hueco de Inicio o delante de la tarjeta del DJ. */
export async function ponerBanda() {
    if (!resumen) return;
    const h = await hablar();
    if (banda?.lang !== h.idioma) {
        const { anio } = resumen;
        const nodo = document.createElement('button');
        nodo.type = 'button';
        nodo.id = 'anioBanda';
        nodo.className = 'anio-banda';
        nodo.lang = h.idioma;
        nodo.setAttribute('aria-label', h.t('aviso_anio', { anio }));
        nodo.innerHTML = html`<span class="anio-banda-textos"><span class="anio-titular" data-titular="${h.t('banda_titular', { anio })}" data-alto="66"></span>
            <span class="anio-banda-pie">${h.t(anio === ESTRENO ? 'banda_estreno' : 'aviso_boton')}</span></span><canvas aria-hidden="true"></canvas>`.toString();
        nodo.addEventListener('click', () => abrirHistoria(anio));
        dibujarDisco(nodo.querySelector('canvas'), ANCHA.matches ? 200 : 110);
        banda?.nodo.remove();
        banda = { nodo, lang: h.idioma };
        ajustarTitular(nodo);
    }
    if (banda.nodo.isConnected) return;
    const hueco = $('anioBanda');
    if (hueco) hueco.replaceWith(banda.nodo);
    else $('inicioDj')?.before(banda.nodo);
}

/** Inicio a la vista y nada encima: ni ventanas, ni el reproductor, ni la pantalla del coche. */
const sePuede = () => document.visibilityState === 'visible'
    && NavigationModule.getCurrentView() === 'homeView'
    && !modales.arriba()
    && $('fullPlayer')?.classList.contains('fp-hidden') !== false
    && !document.body.classList.contains('anio-abierto')
    && !('coche' in document.documentElement.dataset);

async function abrirVentana() {
    const ventana = $(VENTANA);
    const panel = ventana?.querySelector('.auth-modal-content');
    if (!panel) return;
    const h = await hablar();
    const { anio } = resumen;
    panel.lang = h.idioma;
    panel.setAttribute('aria-label', h.t('aviso_anio', { anio }));
    panel.innerHTML = html`<button type="button" class="auth-modal-close anio-aviso-cerrar" aria-label="${h.t('cerrar')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        <div class="anio-aviso-cara"><p>${h.t('aviso_anio', { anio })}</p>${titular(h.t('aviso_titular'), 168)}</div>
        <div class="anio-aviso-disco" aria-hidden="true"><canvas></canvas></div>
        <div class="anio-aviso-pie"><p>${h.t('aviso_texto')}</p>
            <button type="button" class="anio-aviso-ver">${h.t('aviso_boton')}</button>
            <small>${h.t('aviso_hasta', { fecha: h.fecha(new Date(Date.UTC(anio + 1, 0, ULTIMO_DIA))) })}</small></div>`.toString();
    dibujarDisco(panel.querySelector('canvas'), 170);
    ajustarTitular(panel);

    const cerrar = () => closeOverlayOrHideModal(ventana);
    panel.querySelector('.anio-aviso-cerrar').onclick = cerrar;
    ventana.querySelector('.auth-modal-backdrop').onclick = cerrar;
    panel.querySelector('.anio-aviso-ver').onclick = () => {
        // Cerrarla es un «atrás» del historial: la historia apunta la suya después, o se la llevaría
        let ido = false;
        const seguir = () => { if (!ido) { ido = true; abrirHistoria(anio, resumen); } };
        globalThis.addEventListener('popstate', () => setTimeout(seguir), { once: true });
        setTimeout(seguir, 500);
        cerrar();
    };
    ventana.classList.remove('hidden');
    NavigationModule.pushOverlayState(VENTANA);
}

/** La ventana del estreno: una sola vez, cuando no estorbe. */
async function avisarUnaVez(anio) {
    const clave = claveAvisado(anio);
    if (anio !== ESTRENO || await StorageModule.get(clave).catch(() => true)) return;
    for (let i = 0; i < INTENTOS; i++) {
        if (sePuede()) {
            await StorageModule.set(clave, true).catch(() => {});
            await abrirVentana();
            return;
        }
        await new Promise((r) => { setTimeout(r, ENTRE_INTENTOS_MS); });
    }
}

/** Reúne el año y, si hay qué contar, pone la franja y avisa. */
export async function invitar({ anio, abrir }) {
    const leido = await resumenDelAnio(anio);
    try {
        if (leido.suficiente) localStorage.setItem(CLAVE_BANDA, String(anio));
        else localStorage.removeItem(CLAVE_BANDA);
    } catch { /* sin localStorage: la franja llega un momento después */ }
    if (!leido.suficiente) { $('anioBanda')?.remove(); return; }
    resumen = leido;
    abrirHistoria = abrir;
    await letraLista();
    await ponerBanda();
    avisarUnaVez(anio).catch((e) => console.warn('[Resumen]', e));
}

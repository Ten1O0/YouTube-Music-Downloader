/**
 * La pantalla de «Te escucho» (plan 32, fase 3). Pensada para usarla sin mirar:
 * se abre con un toque, pita al empezar y al acabar, y se cierra sola cuando se
 * deja de hablar. Tocar en cualquier sitio, salvo cerrar, manda lo dicho.
 */

import { html, seguro } from '../../core/html.js';
import { NavigationModule } from '../../ui/navigation.js';
import { SVG_MICRO } from './micro.js';
import { grabar, transcribir } from './oir.js';
import { limpiarHabla } from './peticion.js';
import { textoDj } from './textos-dj.js';
import './microfono.css';

const SVG_CERRAR = seguro('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>');

const CAPA = 'djOido';
let capa = null;
let sesion = null;

function montar() {
    if (capa) return;
    capa = document.createElement('section');
    capa.id = CAPA;
    capa.className = 'dj-oido hidden';
    capa.setAttribute('role', 'dialog');
    capa.setAttribute('aria-modal', 'true');
    capa.setAttribute('aria-labelledby', 'djOidoTitulo');
    capa.innerHTML = html`
        <button type="button" class="dj-oido-cerrar" data-oido="cerrar">${SVG_CERRAR}</button>
        <div class="dj-oido-disco" aria-hidden="true">${SVG_MICRO}</div>
        <div class="dj-oido-textos"><h2 id="djOidoTitulo" aria-live="assertive"></h2><p class="dj-oido-pista"></p></div>
        <button type="button" class="dj-oido-listo" data-oido="listo"></button>`.toString();
    document.querySelector('.app-layout').append(capa);
    capa.addEventListener('click', (ev) => {
        if (ev.target.closest('[data-oido="cerrar"]')) { cancelar(); NavigationModule.olvidarOverlay(CAPA); } else sesion?.listo();
    });
    NavigationModule.registrarCapa({ id: CAPA, abierta: () => Boolean(sesion), cerrar: cancelar });
    // Con la app detrás de otra no se sigue escuchando
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && sesion?.oyendo) { cancelar(); NavigationModule.olvidarOverlay(CAPA); } });
}

/** `que`: abriendo (falta el permiso o el micrófono), oyendo, entendiendo o buscando (con lo que se ha oído). */
function fase(que, texto = '') {
    capa.dataset.fase = que;
    capa.querySelector('h2').textContent = que === 'buscando' ? `«${texto}»` : textoDj(que === 'oyendo' ? 'teEscucho' : 'unMomento');
    capa.querySelector('.dj-oido-pista').textContent = que === 'oyendo' ? textoDj('quePedir') : '';
}

function cancelar() {
    sesion?.cancelar();
    ocultar();
}

/** Gasta su entrada del historial y espera a que pase: lo que se abra después va encima de la de antes. */
async function salirDelHistorial() {
    if (globalThis.history.state?.id !== CAPA) return;
    const vuelto = new Promise((si) => { globalThis.addEventListener('popstate', si, { once: true }); });
    NavigationModule.olvidarOverlay(CAPA);
    await Promise.race([vuelto, new Promise((si) => { setTimeout(si, 400); })]);
}

function ocultar() {
    sesion = null;
    capa.classList.add('hidden');
}

/**
 * Escucha una petición y se la da a `atender`, con lo oído a la vista mientras
 * tanto. Devuelve lo que devuelva él, o null si se cierra antes; si no puede
 * oír, lanza NoOigo.
 */
export async function escucharPeticion(atender) {
    montar();
    if (sesion) return null;
    const foco = document.activeElement;
    const corte = new AbortController();
    const grabacion = grabar({
        alAbrir: () => { if (sesion === yo) { yo.oyendo = true; fase('oyendo'); } },
        alNivel: (n) => capa.style.setProperty('--nivel', n.toFixed(2)),
    });
    const yo = { oyendo: false, listo: grabacion.listo, cancelar: () => { grabacion.cancelar(); corte.abort(); } };
    sesion = yo;
    capa.querySelector('[data-oido="cerrar"]').setAttribute('aria-label', textoDj('noEscuchar'));
    capa.querySelector('[data-oido="listo"]').textContent = textoDj('listo');
    capa.style.setProperty('--nivel', '0');
    fase('abriendo');
    capa.classList.remove('hidden');
    NavigationModule.pushOverlayState(CAPA);
    capa.querySelector('[data-oido="cerrar"]').focus({ preventScroll: true });
    try {
        const oido = await grabacion.hecho;
        if (sesion !== yo || !oido) return null;
        yo.oyendo = false;
        if (!oido.texto) fase('entendiendo');
        const texto = oido.texto || await transcribir(oido.audio, corte);
        if (sesion !== yo) return null;
        fase('buscando', limpiarHabla(texto));
        return await atender(texto);
    } catch (err) {
        if (sesion !== yo) return null;
        throw err;
    } finally {
        if (sesion === yo) { ocultar(); await salirDelHistorial(); }
        foco?.focus?.({ preventScroll: true });
    }
}

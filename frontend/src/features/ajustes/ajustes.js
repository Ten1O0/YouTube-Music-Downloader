/**
 * Ajustes (plan 31): una lista corta que lleva a un panel por tema: la cuenta,
 * la reproducción, el DJ y la radio, las descargas, tus datos, el idioma y la
 * aplicación. Antes era una sola hoja con todo seguido.
 *
 * Se abre con el engranaje de la cabecera (o «Ajustes» en la barra lateral).
 * En el móvil, la lista y cada panel ocupan la pantalla, y «atrás» vuelve del
 * panel a la lista; en el escritorio, el panel va al lado de la lista.
 *
 * Los controles de reproducción siguen siendo de player/settings.js, y los de
 * «Tus datos», de sync/datos.js. Lo de la versión viene de apk.js, que se
 * carga aparte (plan 19, T11): se pide al abrir.
 */

import { apiBase, isNative } from '../../config/env.js';
import { i18n } from '../../i18n/language-manager.js';
import { historialDeVersiones, hayVersionNueva } from '../../ui/app-update.js';
import { confirmar } from '../../ui/confirm.js';
import { NavigationModule } from '../../ui/navigation.js';
import { showStatus } from '../../ui/status.js';
import { auth } from '../auth.js';
import { cambiarAjustesDj, leerAjustesDj } from '../dj/ajustes-dj.js';
import { ajustesReproduccion, alCambiarAjustes } from '../player/settings.js';
import { textoAjustes } from './textos-ajustes.js';
import './ajustes.css';

const $ = (id) => document.getElementById(id);
const VISTA = 'ajustesView';
const CAPA = 'ajustesPanel';
const PANELES = ['cuenta', 'reproduccion', 'dj', 'descargas', 'datos', 'idioma', 'app'];
/** El mismo ancho que en ajustes.css. */
const DOS_COLUMNAS = '(min-width: 960px) and (min-height: 641px)';
const enEscritorio = () => globalThis.matchMedia?.(DOS_COLUMNAS).matches ?? false;

/** Pinta la cuenta: con sesión, quién eres y «Cerrar sesión»; sin ella, «Continuar con Google». */
function pintarCuenta() {
    const usuario = auth.isLoggedIn() ? auth.user : null;
    $('ajustesSinSesion').hidden = Boolean(usuario);
    $('ajustesConSesion').hidden = !usuario;
    $('ajustesBorrarCuenta').hidden = !usuario;
    const foto = $('ajustesFilaAvatar');
    foto.hidden = !usuario?.picture;
    foto.src = usuario?.picture || '';
    foto.onerror = () => { foto.hidden = true; };
    resumir('cuenta', usuario ? (usuario.name || usuario.email || '') : i18n.t('sign_in_subtitle'));
    if (!usuario) return;
    const avatar = $('ajustesAvatar');
    avatar.hidden = !usuario.picture;
    avatar.src = usuario.picture || '';
    avatar.onerror = () => { avatar.hidden = true; };
    $('ajustesNombre').textContent = usuario.name || usuario.email || '';
    $('ajustesCorreo').textContent = usuario.name ? (usuario.email || '') : '';
}

/**
 * «Borrar mi cuenta» (plan 21, T6): la cuenta y todo lo suyo en el servidor,
 * tras confirmarlo. Lo del dispositivo se queda; la sesión se cierra.
 */
async function borrarCuenta() {
    const si = await confirmar({
        titulo: i18n.t('delete_account_title'),
        mensaje: i18n.t('delete_account_message'),
        si: i18n.t('delete_account_yes'),
        no: i18n.t('t_cancel'),
        icono: 'delete',
        peligro: true,
    });
    if (!si) return;
    const boton = $('ajustesBorrarBtn');
    boton.disabled = true;
    try {
        const res = await fetch(`${apiBase()}/api/account`, { method: 'DELETE', headers: auth.getAuthHeaders() });
        // 401 o 404: la cuenta ya no está (o el token caducó con ella); igual se cierra la sesión
        if (!res.ok && res.status !== 401 && res.status !== 404) throw new Error(`HTTP ${res.status}`);
        auth.logout();
        showStatus(i18n.t('delete_account_done'), 'success');
    } catch (e) {
        console.warn('[Cuenta] No se pudo borrar:', e);
        showStatus(i18n.t('delete_account_error'), 'error');
    } finally {
        boton.disabled = false;
    }
}

/** Fecha «2026-09-29» como «29 sept 2026» en el idioma de la interfaz. */
function fechaCorta(fecha) {
    const d = new Date(`${fecha}T12:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    try {
        return new Intl.DateTimeFormat(i18n.currentLang, { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
    } catch {
        return fecha;
    }
}

function pintarHistorial(remota, instalada) {
    const versiones = historialDeVersiones(remota, i18n.currentLang);
    $('ajustesHistorial').hidden = !versiones.length;
    $('ajustesVersiones').replaceChildren(...versiones.map((version) => {
        const seccion = document.createElement('section');
        seccion.className = 'actualizacion-version';
        const titulo = document.createElement('h4');
        titulo.textContent = [i18n.t('update_version', { v: version.versionName }), fechaCorta(version.fecha)].filter(Boolean).join(' · ');
        if (instalada?.versionCode === version.versionCode) {
            const tuya = document.createElement('span');
            tuya.className = 'ajustes-tuya';
            tuya.textContent = i18n.t('version_yours');
            titulo.append(' ', tuya);
        }
        const lista = document.createElement('ul');
        lista.append(...version.notas.map((texto) => {
            const li = document.createElement('li');
            li.textContent = texto;
            return li;
        }));
        seccion.append(titulo, lista);
        return seccion;
    }));
}

/**
 * Pinta la versión. En la APK: la instalada y, si hay otra más nueva, el
 * botón para actualizar. En la web: la última de la app Android y el botón
 * para descargarla. Sin conexión, lo que se sepa.
 */
async function pintarVersion(cargarApk) {
    const estado = $('ajustesVersionEstado');
    const actualizar = $('ajustesActualizarBtn');
    const descargar = $('ajustesDescargarBtn');
    let apk;
    try { apk = await cargarApk(); } catch { apk = null; }
    const [instalada, remota] = apk ? await Promise.all([apk.versionInstalada(), apk.versionRemota()]) : [null, null];

    const frases = [];
    if (instalada) frases.push(i18n.t('version_installed', { v: instalada.versionName }));
    const nueva = Boolean(instalada && remota && hayVersionNueva({ instalada: instalada.versionCode, remota }));
    if (!remota) frases.push(i18n.t('version_unknown'));
    else if (!instalada) frases.push(i18n.t('version_web', { v: remota.versionName }));
    else frases.push(nueva ? i18n.t('version_new', { v: remota.versionName }) : i18n.t('version_latest'));
    estado.textContent = frases.join(' ');
    resumir('app', instalada ? frases.join(' ') : textoAjustes('appWeb'));

    actualizar.hidden = !nueva;
    actualizar.onclick = () => apk?.abrirDescargaApk(remota);
    descargar.hidden = Boolean(instalada) || !remota;
    marcarVersionNueva(nueva);
    if (remota) pintarHistorial(remota, instalada);
}

/** El punto en el engranaje cuando hay una versión nueva de la APK (el estilo, en styles.css). */
function marcarVersionNueva(hay) {
    document.documentElement.classList.toggle('version-nueva', hay);
}

// ── La lista: cada fila dice cómo está lo suyo ──

function resumir(panel, texto) {
    const el = document.querySelector(`[data-resumen="${panel}"]`);
    if (el) el.textContent = texto;
}

function pintarResumenes() {
    const r = ajustesReproduccion();
    resumir('reproduccion', [
        r.fundido ? textoAjustes('fundido', { s: r.fundido }) : i18n.t('pb_gapless'),
        r.igualar ? textoAjustes('igualado') : '',
    ].filter(Boolean).join(' · '));
    resumir('dj', textoAjustes(r.radio ? 'radioSi' : 'radioNo'));
    resumir('descargas', textoAjustes('descargasAyuda'));
    resumir('datos', textoAjustes('datosAyuda'));
    resumir('idioma', document.querySelector(`#ajustesView .lang-option[data-lang="${i18n.currentLang}"] .fila-accion-nombre`)?.textContent ?? '');
}

function pintarTextos() {
    document.querySelectorAll('#ajustesView [data-aj]').forEach((el) => { el.textContent = textoAjustes(el.dataset.aj); });
    pintarTitulo();
    pintarResumenes();
}

// ── Los paneles ──

let panelActivo = 'raiz';
/** Se ha abierto directamente en un panel («Tus datos» desde la Biblioteca): atrás sale de Ajustes. */
let directo = false;

const tituloDe = (panel) => (panel === 'raiz' ? i18n.t('settings_title') : textoAjustes(panel));

function pintarTitulo() {
    // En el escritorio la lista está siempre a la vista: el título no cambia
    $('ajustesTitulo').textContent = enEscritorio() ? tituloDe('raiz') : tituloDe(panelActivo);
}

function mostrarPanel(panel) {
    panelActivo = panel;
    const visible = panel === 'raiz' && enEscritorio() ? 'reproduccion' : panel;
    $(VISTA).dataset.panelActivo = panel;
    document.querySelectorAll('#ajustesView [data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== visible; });
    document.querySelectorAll('#ajustesLista [data-ir]').forEach((b) => {
        if (b.dataset.ir === visible) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
    });
    pintarTitulo();
    pintarResumenes();
    const scroll = document.querySelector('.main-content');
    if (scroll && !enEscritorio()) scroll.scrollTop = 0;
    document.dispatchEvent(new CustomEvent('panel-ajustes', { detail: visible }));
}

/** Entra en un panel. En el móvil deja su entrada en el historial, para que «atrás» vuelva a la lista. */
function entrarEnPanel(panel) {
    if (!PANELES.includes(panel) || panel === panelActivo) return;
    if (!enEscritorio()) NavigationModule.pushOverlayState(CAPA);
    mostrarPanel(panel);
    if (!enEscritorio()) $('ajustesTitulo').focus({ preventScroll: true });
}

function volverALaLista() {
    const antes = panelActivo;
    mostrarPanel('raiz');
    document.querySelector(`#ajustesLista [data-ir="${antes}"]`)?.focus({ preventScroll: true });
}

/** Abre Ajustes, en su lista o directamente en un panel. */
export function abrirAjustes(panel = 'raiz') {
    if (NavigationModule.getCurrentView() === VISTA) {
        if (panel !== 'raiz') entrarEnPanel(panel);
        else if (panelActivo !== 'raiz' && !directo && !enEscritorio()) NavigationModule.closeOverlay();
        else mostrarPanel('raiz');
        return;
    }
    directo = panel !== 'raiz';
    pintarCuenta();
    pintarTextos();
    pintarDj();
    pintarSalida();
    mostrarPanel(panel);
    NavigationModule.switchView(VISTA);
    pintarVersion(cargarApkAjustes).catch((e) => console.warn('[Ajustes] versión:', e));
}

// ── El DJ: cuántas canciones que no tienes y si habla ──

async function pintarDj() {
    const { nuevas, voz } = await leerAjustesDj();
    if ($('djVoz')) $('djVoz').checked = voz;
    document.querySelectorAll('#djNuevas [data-nuevas]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.nuevas === nuevas)));
}

// ── Por dónde salen las descargas, solo en la app de Android (plan 41) ──

async function pintarSalida(elegido) {
    if (!isNative()) return;
    const m = await import('../download/salida-movil.js');
    if (elegido) await m.cambiarModoDeSalida(elegido);
    const modo = await m.modoDeSalida();
    document.querySelectorAll('#salidaModos [data-salida]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.salida === modo)));
    if (!elegido) $('salidaMovil').hidden = !await m.salidaEncendida();
}

let cargarApkAjustes = async () => null;

/** @param {{ cargarApk: () => Promise<typeof import('../apk.js')> }} o */
export function initAjustes({ cargarApk }) {
    if (!$(VISTA)) return;
    cargarApkAjustes = cargarApk;
    $('ajustesTitulo').tabIndex = -1;
    for (const id of ['mobileAjustesBtn', 'sidebarAjustesBtn']) $(id)?.addEventListener('click', () => abrirAjustes());
    $('libraryDataBtn')?.addEventListener('click', () => abrirAjustes('datos'));
    $('ajustesVolver')?.addEventListener('click', () => NavigationModule.closeOverlay());
    $('ajustesLista')?.addEventListener('click', (e) => {
        const fila = e.target.closest('[data-ir]');
        if (fila) entrarEnPanel(fila.dataset.ir);
    });
    NavigationModule.registrarCapa({
        id: CAPA,
        abierta: () => NavigationModule.getCurrentView() === VISTA && panelActivo !== 'raiz' && !directo && !enEscritorio(),
        cerrar: volverALaLista,
    });
    // Al salir, la próxima vez se empieza por la lista
    document.addEventListener('vista-cambiada', (e) => {
        if (e.detail !== VISTA) { directo = false; if (panelActivo !== 'raiz') mostrarPanel('raiz'); }
    });
    globalThis.matchMedia?.(DOS_COLUMNAS).addEventListener?.('change', () => mostrarPanel(panelActivo));

    $('djNuevas')?.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-nuevas]');
        if (!b) return;
        await cambiarAjustesDj({ nuevas: b.dataset.nuevas });
        pintarDj();
    });
    $('salidaModos')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-salida]');
        if (b) pintarSalida(b.dataset.salida);
    });
    $('djVoz')?.addEventListener('change', (e) => cambiarAjustesDj({ voz: e.target.checked }));
    // Iniciar y cerrar sesión, encima de los ajustes: al volver, ya pintados
    $('ajustesLoginBtn')?.addEventListener('click', () => auth.showModal());
    $('ajustesLogoutBtn')?.addEventListener('click', () => auth.showLogoutConfirm());
    $('ajustesBorrarBtn')?.addEventListener('click', borrarCuenta);
    document.addEventListener('sesion-cambiada', pintarCuenta);
    document.addEventListener('idioma-cambiado', () => { pintarTextos(); pintarCuenta(); });
    alCambiarAjustes(pintarResumenes);
}

/**
 * Actualizar la app sin pasar por la web (plan 39): la ventana del aviso baja
 * la versión nueva, con su barra, y abre la de instalar de Android. Lo hace el
 * plugin Actualizar, que solo baja nuestra APK y comprueba su firma.
 *
 * Si algo falla, queda la página de descarga de siempre.
 */

import { textoBytes } from '../core/peso.js';
import { i18n } from '../i18n/language-manager.js';
import { closeOverlayOrHideModal } from '../ui/navigation.js';
import { textosInstalar } from './apk-textos.js';

const plugin = () => globalThis.Capacitor?.Plugins?.Actualizar;

/** ¿Sabe esta app actualizarse sola? Las anteriores al plan 39 y la web, no. */
export const sabeInstalar = () => Boolean(globalThis.Capacitor?.isPluginAvailable?.('Actualizar') && plugin());

/**
 * Baja la versión y abre la instalación, en la ventana del aviso ya abierta.
 * `porLaWeb` abre la página de descarga, y `alCerrar` avisa de que se ha cerrado.
 */
export async function instalarEnLaApp(modal, remota, { porLaWeb, alCerrar }) {
    const t = textosInstalar(i18n.currentLang);
    const texto = modal.querySelector('.actualizacion-texto');
    const principal = document.getElementById('appUpdateDownload');
    const segundo = document.getElementById('appUpdateLater');
    const barra = document.createElement('progress');
    barra.className = 'actualizacion-barra';
    barra.max = 1;
    barra.setAttribute('aria-label', t.empezando);
    const antes = { texto: texto.textContent, principal: principal.textContent, segundo: segundo.textContent };
    texto.setAttribute('role', 'status');

    let cerrada = false;
    const cerrar = () => closeOverlayOrHideModal(modal);
    document.getElementById('appUpdateClose').onclick = cerrar;
    modal.querySelector('.auth-modal-backdrop').onclick = cerrar;

    /** Los dos botones de cada paso; sin el principal, solo queda el de abajo. */
    const pintar = (frase, boton, otro) => {
        texto.textContent = frase;
        principal.hidden = !boton;
        if (boton) [principal.textContent, principal.onclick] = boton;
        [segundo.textContent, segundo.onclick] = otro;
    };
    const irALaWeb = () => { porLaWeb(); cerrar(); };

    const instalar = async () => {
        try {
            await plugin().instalar();
        } catch (e) {
            fallar(e);
        }
    };
    function fallar(e) {
        // Si ha vuelto sin dar el permiso, la ventana sigue lista para instalar
        if (cerrada || e?.code === 'permiso') return;
        barra.remove();
        // Sin conexión se puede repetir; si lo que llega no vale, repetir no arregla nada
        if (e?.code === 'descarga') pintar(t.fallo, [t.reintentar, bajar], [t.web, irALaWeb]);
        else pintar(t.noValida, [t.web, irALaWeb], [antes.segundo, cerrar]);
    }
    async function bajar() {
        pintar(t.empezando, null, [t.cancelar, cerrar]);
        barra.removeAttribute('value');
        texto.after(barra);
        const oyente = await plugin().addListener('progreso', ({ hecho, total }) => {
            if (cerrada || !(total > 0)) return;
            barra.value = hecho / total;
            texto.textContent = t.bajando.replace('{hecho}', textoBytes(hecho)).replace('{total}', textoBytes(total));
        });
        try {
            await plugin().descargar({ version: Number(remota.versionCode) });
            if (cerrada) return;
            barra.remove();
            pintar(t.lista, [t.instalar, instalar], [antes.segundo, cerrar]);
            await instalar();
        } catch (e) {
            fallar(e);
        } finally {
            oyente?.remove?.();
        }
    }

    // Cerrarla, también con el «atrás» de Android, para la descarga: si no, la
    // instalación saltaría un rato después sin venir a cuento
    alCerrar.then(() => {
        cerrada = true;
        plugin().cancelar().catch(() => {});
        barra.remove();
        texto.removeAttribute('role');
        texto.textContent = antes.texto;
        principal.hidden = false;
        principal.textContent = antes.principal;
        segundo.textContent = antes.segundo;
    });
    await bajar();
}

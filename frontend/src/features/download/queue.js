/**
 * Cola de descargas en curso y su panel.
 */

import { apiBase } from '../../config/env.js';
import { i18n } from '../../i18n/language-manager.js';
import { metaDe } from '../../ui/motion/marcha.js';
import { PRIORIDAD, tarea } from '../../ui/tareas.js';

// ========================================
// Queue Manager (Visual Panel)
// ========================================
const queuePanel = document.getElementById('queuePanel');

/**
 * Estado de las descargas en curso (plan 09, T13).
 *
 * Aquí vive solo el estado; lo pinta una vista de src/ui/descargas/, que se
 * carga con la primera descarga: la isla en el móvil y los avisos en el escritorio. Si cambia el ancho de
 * la ventana, se cambia de vista en vivo con las mismas descargas.
 */
/** La fila de la canción también enseña cuánto lleva (ui/descargas/gestos.js). `null`: ya no se descarga. */
function avanceDeFila(info, valor, hecha = false) {
    const videoId = info?.videoId || info?.id;
    if (videoId) document.dispatchEvent(new CustomEvent('descarga-avance', { detail: { videoId, valor, hecha } }));
}

class QueueManager {
    constructor() {
        this.items = new Map(); // id -> { id, info, status, percent, message, tramo }
        this.vista = null;
        this.vistas = null;
        this.anunciador = document.getElementById('dlAnuncios');
        this.movil = globalThis.matchMedia?.('(max-width: 767px)');
        // De fondo, para que la primera descarga ya salga volando de su canción
        if (queuePanel) tarea(() => this.prepararVista(), { prioridad: PRIORIDAD.baja }).catch(() => {});
        this.movil?.addEventListener?.('change', () => { if (this.vistas) this.montarVista(); });
    }

    /** Las vistas y sus muelles no van en el arranque: se piden con la primera descarga. */
    async prepararVista() {
        if (this.vistas || !queuePanel) return;
        this.cargando ??= import('../../ui/descargas/vistas.js').then((m) => m.vistasDescargas).catch((e) => { this.cargando = null; throw e; });
        this.vistas = await this.cargando;
        if (!this.vista) this.montarVista();
    }

    montarVista() {
        this.vista?.destroy();
        const { createIslandView, createBannerView } = this.vistas;
        const opciones = {
            root: queuePanel,
            t: (clave, params) => i18n.t(clave, params),
            onCancel: (id) => this.cancel(id),
            // Un lote que terminó con fallos (plan 20)
            onRetry: (id) => this.items.get(id)?.alReintentar?.(),
            onDismiss: (id) => this.remove(id),
        };
        this.vista = this.movil?.matches ? createIslandView(opciones) : createBannerView(opciones);
        for (const item of this.items.values()) this.vista.add(item);
    }

    /** Anuncio para lectores de pantalla (región aria-live). */
    anunciar(texto) {
        if (!this.anunciador) return;
        this.anunciador.textContent = '';
        setTimeout(() => { this.anunciador.textContent = texto; }, 50);
    }

    /** Sin vista todavía, al montarla se añaden todas las que haya. */
    mostrar(item) {
        if (this.vista) this.vista.add(item);
        else this.prepararVista().catch((e) => console.warn('[Descargas] Sin avisos:', e));
    }

    /**
     * `alCancelar`: para tareas que no son descargas del servidor (importar
     * audios del móvil). Cancelarlas es cosa de quien las lanzó.
     */
    add(id, videoInfo, { alCancelar } = {}) {
        const item = { id, info: { ...videoInfo }, status: 'starting', percent: 0, message: '', alCancelar };
        this.items.set(id, item);
        this.mostrar(item);
        this.quitarIntentos(item);
        this.anunciar(i18n.t('hud_announce_start', { title: videoInfo?.title || '' }));
    }

    /** El intento de antes de la misma canción, aún a la vista: con él parecían dos descargas. */
    quitarIntentos({ id, info }) {
        const cual = info.videoId || info.id;
        for (const i of cual ? [...this.items.values()] : []) {
            if (i.id !== id && i.tipo !== 'lote' && ['error', 'complete'].includes(i.status) && (i.info.videoId || i.info.id) === cual) this.remove(i.id);
        }
    }

    /**
     * El aviso sale al pulsar, antes de que el servidor conteste (plan 24): con
     * un id provisional que, al llegar el de verdad, cambia por él sin que el
     * aviso se mueva. La isla guarda el propio objeto y le basta con su id.
     */
    renombrar(viejo, nuevo, info) {
        const item = this.items.get(viejo);
        if (!item) return false;
        this.items.delete(viejo);
        item.id = nuevo;
        item.alCancelar = undefined;   // desde ya se cancela en el servidor
        if (info) item.info = { ...item.info, ...info };
        this.items.set(nuevo, item);
        this.vista?.renombrar?.(viejo, nuevo);
        this.vista?.update(item);
        return true;
    }

    update(id, percent, message, extras) {
        const item = this.items.get(id);
        if (!item || item.status === 'cancelling') return;
        item.percent = percent;
        item.status = 'downloading';
        item.tramo = extras?.tramo;
        avanceDeFila(item.info, percent);
        item.message = message || i18n.t('downloading');
        if (extras?.title) item.info.title = extras.title;
        if (extras?.thumbnail) item.info.thumbnail = extras.thumbnail;
        this.vista?.update(item);
    }

    /** Lo que va llegando a este dispositivo del fichero ya hecho, de 0 a 1 (null si no se sabe). */
    guardando(id, parte) {
        const tramo = { fase: 'recoger', parte };
        this.update(id, metaDe(tramo), '', { tramo });
    }

    // ─── Lotes (plan 20): un solo aviso para muchas canciones ───

    /** Un lote: «Lista · 0 de 35». Cancelarlo es cosa de quien lo lanzó. */
    addLote(id, info, { alCancelar } = {}) {
        const item = {
            id, tipo: 'lote', info: { ...info }, status: 'starting', percent: 0, message: '', alCancelar,
            lote: { total: info.total ?? 0, hechas: 0, fallidas: 0, enCurso: [] },
        };
        this.items.set(id, item);
        this.mostrar(item);
        this.anunciar(i18n.t('hud_announce_start', { title: info?.title || '' }));
    }

    /** `estado`: el de estadoDelLote; `resumen`: el del servidor (qué se está bajando ahora). */
    actualizarLote(id, estado, resumen) {
        const item = this.items.get(id);
        if (!item || item.status === 'cancelling') return;
        item.status = 'downloading';
        item.percent = estado.percent;
        item.lote = {
            total: estado.total,
            hechas: estado.hechas,
            fallidas: estado.fallidas,
            enCurso: (resumen?.canciones ?? []).filter((c) => c.estado === 'descargando')
                .map((c) => ({ titulo: c.titulo, videoId: c.videoId })),
        };
        const faltan = new Set(estado.porRecoger?.map((c) => c.downloadId));
        for (const c of resumen?.canciones ?? []) {
            if (c.estado === 'descargando') avanceDeFila(c, 90 * (c.avance ?? 0));
            else if (c.estado !== 'en_cola') avanceDeFila(c, faltan.has(c.downloadId) ? 90 : null, c.estado === 'hecha');
        }
        this.vista?.update(item);
    }

    /**
     * Fin del lote. Todo bien: «35 descargadas», un momento. Con fallos: se
     * queda a la vista, con «Reintentar», hasta que se cierra.
     */
    terminarLote(id, { hechas, fallidas, total, cancelado }, { alReintentar } = {}) {
        const item = this.items.get(id);
        if (!item) return;
        if (cancelado) { this.remove(id); return; }
        item.lote = { ...item.lote, total, hechas, fallidas: fallidas.length, enCurso: [], nombresFallidas: fallidas.map((f) => f.title) };
        item.percent = 100;
        if (fallidas.length) {
            item.status = 'error';
            item.alReintentar = alReintentar ? () => { this.remove(id); alReintentar(); } : null;
            this.vista?.fail(item);
            this.anunciar(i18n.t('hud_batch_partial', { n: hechas, total, fallidas: fallidas.length }));
            return;
        }
        item.status = 'complete';
        item.info.textoHecho = i18n.t('hud_batch_done', { n: hechas });
        this.vista?.complete(item);
        this.anunciar(i18n.t('hud_batch_done', { n: hechas }));
        this.retirarTras(id, (this.vista?.dwell.complete ?? 1500) + 1200);
    }

    /** Si alguna descarga está en marcha (para no medir sonoridad a la vez, plan 12). */
    hayActivas() {
        return [...this.items.values()].some((i) => i.status === 'starting' || i.status === 'downloading');
    }

    complete(id, { textoHecho } = {}) {
        const item = this.items.get(id);
        if (!item) return;
        if (textoHecho) item.info.textoHecho = textoHecho;
        item.status = 'complete';
        item.percent = 100;
        avanceDeFila(item.info, null, true);
        this.vista?.complete(item);
        this.anunciar(i18n.t('hud_announce_done', { title: item.info?.title || '' }));
        this.retirarTras(id, this.vista?.dwell.complete ?? 1500);
    }

    fail(id) {
        const item = this.items.get(id);
        if (!item) return;
        item.status = 'error';
        avanceDeFila(item.info, null);
        this.vista?.fail(item);
        this.retirarTras(id, this.vista?.dwell.error ?? 2000);
    }

    /** Deja ver el aviso terminado un momento; con el ratón encima, espera. */
    retirarTras(id, ms) {
        const intentar = () => {
            if (!this.items.has(id)) return;
            if (this.vista?.retener()) { setTimeout(intentar, 400); return; }
            this.remove(id);
        };
        setTimeout(intentar, ms);
    }

    async cancel(id) {
        const item = this.items.get(id);
        if (!item || item.status === 'cancelling') return;
        if (item.alCancelar) {
            item.alCancelar();
            this.remove(id);
            return;
        }
        const anterior = item.status;
        item.status = 'cancelling';
        this.vista?.update(item);
        try {
            const response = await fetch(`${apiBase()}/api/cancel/${id}`, { method: 'POST' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            this.remove(id);
        } catch (error) {
            console.error('Cancel error:', error);
            item.status = anterior;
            item.message = i18n.t('error_download');
            this.vista?.update(item);
        }
    }

    remove(id) {
        const item = this.items.get(id);
        if (!item) return;
        avanceDeFila(item.info, null);
        this.items.delete(id);
        this.vista?.remove(id);
    }
}

export const queueManager = new QueueManager();

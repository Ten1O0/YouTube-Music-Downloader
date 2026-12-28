/**
 * Lo que dicen los avisos de descarga (plan 09, T13). Puro: el dibujo está en
 * ui/descargas/ (isla.js en el móvil, banners.js en el escritorio) y se carga
 * con la primera descarga.
 *
 * QueueManager guarda el estado de las descargas y las dos vistas cumplen la
 * misma interfaz:
 *
 *     add(item) · update(item) · complete(item) · fail(item) · remove(id)
 *     retener() → true mientras no conviene retirar nada (ratón encima)
 *     dwell     → cuánto se deja ver un aviso terminado antes de irse
 *     destroy()
 *
 * `item` es el objeto del gestor: { id, info: { title, thumbnail }, status,
 * percent, message }. Las vistas lo leen, nunca lo modifican.
 */

export const terminado = (i) => i.status === 'complete' || i.status === 'error';

/** Recuento y progreso medio: lo que dice la isla cuando hay varias. */
export function resumenDescargas(items) {
    const activos = items.filter(i => !terminado(i));
    const base = activos.length ? activos : items;
    const percent = base.length ? base.reduce((s, i) => s + (i.percent || 0), 0) / base.length : 0;
    return { total: items.length, activos: activos.length, percent: Math.max(0, Math.min(100, percent)) };
}

/**
 * Lo que dice el aviso de un lote (plan 20): «12 de 35» mientras dura, «35
 * descargadas» al terminar, «33 de 35 · 2 no se pudieron» si falló alguna.
 */
export function textoDeLote(item, t) {
    const l = item?.lote ?? {};
    if (item?.status === 'complete') return t('hud_batch_done', { n: l.hechas ?? 0 });
    if (item?.status === 'error') return t('hud_batch_partial', { n: l.hechas ?? 0, total: l.total ?? 0, fallidas: l.fallidas ?? 0 });
    if (item?.status === 'cancelling') return t('cancelling');
    return t('hud_batch_progress', { n: l.hechas ?? 0, total: l.total ?? 0 });
}

/**
 * Las filas de la isla desplegada. Un lote enseña debajo lo que se está
 * bajando y, si terminó con fallos, cuáles fallaron (hasta 3 de cada). Cuando
 * hay una sola no lleva fila: ya la enseña la cabecera, y salía dos veces.
 */
export function filasDeIsla(items, max = 4) {
    const filas = [];
    for (const item of items) {
        if (items.length > 1) filas.push({ tipo: 'item', item });
        if (item.tipo !== 'lote') continue;
        const subs = item.status === 'error'
            ? (item.lote?.nombresFallidas ?? []).slice(0, 3).map((titulo) => ({ titulo, fallida: true }))
            : (item.lote?.enCurso ?? []).slice(0, 3).map((c) => ({ titulo: c.titulo }));
        for (const sub of subs) filas.push({ tipo: 'sub', item, ...sub });
        if (item.status === 'error' && item.alReintentar) filas.push({ tipo: 'acciones', item });
    }
    return filas.slice(0, max + 4);
}

/** Posición vertical de cada banner, del más nuevo al más antiguo; null si no cabe. */
export function posicionesPila(alturas, hueco = 10, max = 3) {
    let y = 0;
    return alturas.map((h, i) => {
        if (i >= max) return null;
        const actual = y;
        y += h + hueco;
        return actual;
    });
}

/** Texto al terminar: «Descargada», o el que traiga la tarea («12 importadas»). */
export const textoHecho = (item, t) => item?.info?.textoHecho || t('hud_done');

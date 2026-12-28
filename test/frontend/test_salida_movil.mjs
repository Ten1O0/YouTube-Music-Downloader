/**
 * Por dónde salen las descargas de la app de Android (plan 41): de fábrica, por
 * la conexión del móvil, también con datos. Lo que elija el usuario se respeta.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './harness.mjs';

/** La app con el enlace nativo simulado. `guardado`: lo que el usuario eligió, si eligió. */
function conSalida(guardado) {
    const { api, context } = loadApp({ isNative: true });
    const abiertas = [];
    let valor = guardado;
    context.Capacitor.isPluginAvailable = (p) => p === 'Salida';
    context.Capacitor.Plugins.Salida = {
        abrir: async (o) => { abiertas.push(o); }, cerrar: async () => {}, addListener: () => {},
    };
    context.AbortSignal = AbortSignal;
    context.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ficha: 'f1' }) });
    api.StorageModule.get = async () => valor;
    api.StorageModule.set = async (_k, v) => { valor = v; };
    return { api, abiertas };
}

test('sin haber elegido nada: siempre por el móvil, también con datos', async () => {
    const { api, abiertas } = conSalida(undefined);
    assert.equal(await api.modoDeSalida(), 'siempre');
    assert.equal((await api.pedirSalida()).salida, 'f1');
    assert.equal(abiertas[0].datosMoviles, true);
});

test('quien eligió solo Wi-Fi o nunca lo conserva', async () => {
    const wifi = conSalida('wifi');
    await wifi.api.pedirSalida();
    assert.equal(wifi.abiertas[0].datosMoviles, false);

    const no = conSalida('no');
    assert.equal((await no.api.pedirSalida()).salida, undefined);
    assert.equal(no.abiertas.length, 0);
});

test('se puede apagar, y se recuerda', async () => {
    const { api } = conSalida(undefined);
    await api.cambiarModoDeSalida('no');
    assert.equal(await api.modoDeSalida(), 'no');
});

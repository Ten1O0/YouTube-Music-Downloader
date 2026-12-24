/**
 * Mide cómo entiende el DJ lo que se le pide (plan 32, fase 2): reglas y modelo,
 * por el mismo camino que la app.
 *
 *     node scripts/dj/medir.mjs http://127.0.0.1:5000 [ajuste|reserva] [-v]
 *
 * Hace falta el backend con DJ_MODELO_URL y YTDL_DISABLE_RATELIMIT=1. Las
 * peticiones de «ajuste» son con las que se retocan las reglas y las
 * instrucciones; las de «reserva» no se miran al retocar: dicen cómo irá con
 * peticiones nuevas.
 *
 * Cada una lleva lo que tiene que salir (expresiones regulares en estilo,
 * canción, artistas y evitar). Lo que no lleva tiene que salir vacío, salvo el
 * estilo y la energía.
 */

import { readFileSync } from 'node:fs';
import { juntar, leerPeticion, llano } from '../../frontend/src/features/dj/peticion.js';

const [url, grupo = 'ajuste', verTodo] = process.argv.slice(2);
const TUYO = {
    artistas: ['Estopa', 'Izal', 'Leiva', 'Rosalía', 'Vetusta Morla', 'Dua Lipa', 'Quevedo', 'Los Suaves', 'Melendi', 'Ana'],
    canciones: ['La raja de tu falda', 'Copacabana', 'La mujer de verde', 'Terriblemente cruel', 'Malamente'],
    listas: ['Gimnasio', 'Para el coche', 'Techno 2026', 'Cena con amigos', 'Canciones de papá'],
};

function fallos(p, bien) {
    const accion = (bien.accion ?? 'poner').split(' ');
    if (!accion.includes(p.accion)) return [`accion=${p.accion}`];
    if (bien.accion === 'no_musical') return [];
    const mal = [];
    const va = (patron, texto) => new RegExp(patron).test(llano(texto)) || new RegExp(patron).test(texto.toLowerCase());
    if (bien.estilo && !va(bien.estilo, p.estilo)) mal.push(`estilo=«${p.estilo}»`);
    if (bien.cancion ? !va(bien.cancion, p.cancion) : p.cancion) mal.push(`cancion=«${p.cancion}»`);
    for (const campo of ['artistas', 'evitar']) {
        const hay = p[campo].join(' ');
        if ((bien[campo] ?? []).some((x) => !va(x, hay)) || (hay && !bien[campo])) mal.push(`${campo}=${JSON.stringify(p[campo])}`);
    }
    for (const [campo, defecto] of [['lista', ''], ['fuente', 'cualquiera']]) {
        if (!(bien[campo] ?? defecto).split('|').includes(p[campo])) mal.push(`${campo}=«${p[campo]}»`);
    }
    if (bien.energia && !bien.energia.split(' ').includes(p.energia)) mal.push(`energia=${p.energia}`);
    return mal;
}

const casos = JSON.parse(readFileSync(new URL('peticiones.json', import.meta.url), 'utf8'))[grupo];
const tiempos = [];
let aciertos = 0;
for (const c of casos) {
    const lectura = leerPeticion(c.texto, { ...TUYO, listas: c.listas ?? TUYO.listas });
    let ficha = null;
    if (lectura.resto) {
        const t = performance.now();
        const res = await fetch(`${url}/api/dj/entender`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ texto: lectura.pregunta, pistas: lectura.pistas }),
        });
        tiempos.push((performance.now() - t) / 1000);
        if (!res.ok) throw new Error(`${res.status}: ¿está el modelo en marcha?`);
        ({ ficha } = await res.json());
    }
    const plan = juntar(lectura, ficha);
    const mal = fallos(plan, c.bien);
    aciertos += mal.length ? 0 : 1;
    const lleno = Object.fromEntries(Object.entries(plan).filter(([, v]) => v && v.length !== 0 && !['igual', 'cualquiera'].includes(v)));
    if (mal.length || verTodo) console.log(mal.length ? '✗' : '✓', ficha ? 'modelo' : 'reglas', '|', c.texto, '→', mal.length ? mal.join('; ') : '', JSON.stringify(lleno));
}
tiempos.sort((a, b) => a - b);
console.log(`${grupo}: ${aciertos}/${casos.length} · ${casos.length - tiempos.length} solo con reglas · el modelo, ${tiempos[tiempos.length >> 1]?.toFixed(1)} s de mediana y ${tiempos.at(-1)?.toFixed(1)} s el peor`);

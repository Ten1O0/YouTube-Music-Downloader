/**
 * La voz, dibujada (plan 40). Nueve barras que suben con lo que se dice, los
 * graves en el centro; en silencio respiran, para que se vea que sigue ahí. Al
 * callar se quedan en puntos y la luz da vueltas mientras se piensa; cuando se
 * ha entendido, cierra el círculo y sale el visto. Un solo dibujo que cambia de
 * forma, sin cortes entre una fase y la siguiente.
 */

import { html, seguro } from '../../core/html.js';
import { Borde, Vuelta } from '../../ui/motion/luz.js';
import { Spring, physics, prefersReducedMotion, scheduler } from '../../ui/motion/spring.js';

const BARRAS = 9;
const CENTRO = (BARRAS - 1) / 2;
/** Ancho y alto de la pieza en cada fase, en partes de su lado. */
const FORMAS = { abriendo: [1.5, 0.62], oyendo: [2.05, 1], entendiendo: [1.42, 0.5], buscando: [0.62, 0.62] };
const MUELLE_BARRA = physics({ duration: 0.2, bounce: 0.28 });
const MUELLE_FORMA = { duration: 0.32, bounce: 0.3 };

export const vozHtml = () => html`<div class="dj-voz" aria-hidden="true"><canvas></canvas>
    ${seguro('<svg class="dj-voz-visto" viewBox="0 0 24 24"><path pathLength="1" d="M5.5 12.6l4.4 4.4 8.9-9.6"/></svg>')}</div>`;

/** Lo alto que está cada barra, de 0 a 1, según las bandas de la voz (de graves a agudos). Pura. */
export function alturasDeVoz(bandas, segundos) {
    const fuerza = Math.max(0, ...bandas);
    return Array.from({ length: BARRAS }, (_, i) => {
        const lejos = Math.abs(i - CENTRO);
        const respira = 0.07 + 0.05 * Math.sin(segundos * 2.4 - lejos * 0.7);
        const voz = bandas[lejos] ?? 0;
        return Math.min(1, voz + respira * (1 - Math.min(1, fuerza * 4)));
    });
}

export class DibujoVoz {
    #cuadro = 0;
    #antes = 0;
    #inicio = 0;
    #vuelta = new Vuelta();
    #barras = Array.from({ length: BARRAS }, () => ({ x: 0, v: 0 }));
    #fase = 'abriendo';
    /** Devuelve las bandas de la voz ahora mismo; la pone quien abre el micrófono. */
    escuchar = () => [];

    constructor(el) {
        this.el = el;
        this.lienzo = el.querySelector('canvas');
        this.borde = new Borde(el, { grosor: 3 });
        this.ancho = this.alto = 0;
        this.mAncho = new Spring({ preset: MUELLE_FORMA, precision: 0.4, onUpdate: (v) => { this.ancho = v; } });
        this.mAlto = new Spring({ preset: MUELLE_FORMA, precision: 0.4, onUpdate: (v) => { this.alto = v; } });
        this.paso = this.paso.bind(this);
    }

    empezar() {
        this.#vuelta = new Vuelta();
        this.#fase = 'abriendo';
        this.escuchar = () => [];
        this.el.removeAttribute('data-cerrada');
        this.lado = Number.parseFloat(getComputedStyle(this.el).getPropertyValue('--lado')) || 132;
        this.color = getComputedStyle(this.el).color;
        const [w, h] = FORMAS.abriendo;
        this.mAncho.jump(w * this.lado * 0.8);
        this.mAlto.jump(h * this.lado * 0.8);
        this.#antes = this.#inicio = scheduler.now();
        this.fase('abriendo');
        this.parar();
        this.#cuadro = scheduler.request(this.paso);
    }

    fase(que) {
        this.#fase = que;
        const [w, h] = FORMAS[que];
        const calma = que === 'buscando' ? { duration: 0.34, bounce: 0.12 } : MUELLE_FORMA;
        this.mAncho.to(w * this.lado, { preset: calma });
        this.mAlto.to(h * this.lado, { preset: calma });
    }

    parar() {
        if (this.#cuadro) scheduler.cancel(this.#cuadro);
        this.#cuadro = 0;
    }

    paso(ahora) {
        const t = ahora ?? scheduler.now();
        const dt = Math.min(0.1, Math.max(0, (t - this.#antes) / 1000)) / scheduler.slow;
        this.#antes = t;
        const segundos = (t - this.#inicio) / 1000 / scheduler.slow;
        const oyendo = this.#fase === 'oyendo', entendida = this.#fase === 'buscando';
        const { ancho, alto } = this;

        this.el.style.width = `${ancho.toFixed(1)}px`;
        this.el.style.height = `${alto.toFixed(1)}px`;
        this.el.style.borderRadius = `${(alto / 2).toFixed(1)}px`;

        // Oyendo, el borde está quieto y encendido; pensando, corre; al entender, se cierra
        if (prefersReducedMotion() || oyendo) this.#vuelta.fijar(1);
        else if (entendida) this.#vuelta.avanzar(dt, 1);
        else { if (this.#vuelta.firmeza === 1) this.#vuelta = new Vuelta(); this.#vuelta.avanzar(dt, null); }
        this.borde.pintar({ ancho, alto, radio: alto / 2, vuelta: this.#vuelta, opacidad: oyendo ? 0.45 : 1 });
        this.el.toggleAttribute('data-cerrada', entendida && (this.#vuelta.cerrada || prefersReducedMotion()));

        const metas = oyendo ? alturasDeVoz(this.escuchar(), segundos) : new Array(BARRAS).fill(0);
        this.#barras.forEach((b, i) => {
            for (let queda = dt; queda > 1e-6; queda -= 1 / 300) {
                const h = Math.min(queda, 1 / 300);
                b.v += (MUELLE_BARRA.stiffness * (metas[i] - b.x) - MUELLE_BARRA.damping * b.v) * h;
                b.x += b.v * h;
            }
        });
        this.#dibujar(entendida ? 0 : 1, !oyendo && !entendida);
        this.#cuadro = scheduler.request(this.paso);
    }

    #opacidad = 1;

    #dibujar(opacidad, puntos) {
        const { ancho, alto, lienzo } = this;
        const densidad = Math.min(2, globalThis.devicePixelRatio || 1);
        const w = Math.round(ancho * densidad), h = Math.round(alto * densidad);
        if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
        const c = lienzo.getContext('2d');
        this.#opacidad += (opacidad - this.#opacidad) * 0.3;
        c.setTransform(densidad, 0, 0, densidad, 0, 0);
        c.clearRect(0, 0, ancho, alto);
        if (this.#opacidad < 0.02) return;
        c.globalAlpha = this.#opacidad;
        c.fillStyle = this.color;
        const paso = (ancho * 0.72) / BARRAS, grueso = Math.min(paso * 0.52, this.lado * 0.075);
        const recorrido = Math.max(0, alto * 0.68 - grueso);
        const luz = (this.#vuelta.fin % 1) * (BARRAS + 1) - 1;
        this.#barras.forEach((b, i) => {
            const alza = puntos && !prefersReducedMotion() ? Math.exp(-(((luz - i) / 1.2) ** 2)) : 0;
            const largo = grueso * (1 + 0.3 * alza) + recorrido * Math.max(0, b.x);
            const x = ancho / 2 + (i - CENTRO) * paso - grueso / 2, y = alto / 2 - largo / 2 - alza * alto * 0.1;
            c.beginPath();
            if (c.roundRect) c.roundRect(x, y, grueso, largo, grueso / 2); else c.rect(x, y, grueso, largo);
            c.fill();
        });
    }
}

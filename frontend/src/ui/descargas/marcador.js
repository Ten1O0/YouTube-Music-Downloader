/**
 * Lo que tienen en común la isla y los avisos del escritorio (plan 40): el
 * número, la luz del borde, los puntos de la espera y el visto del final. Se
 * mueve una vez por fotograma y se para cuando no queda nada que mover.
 */

import { html, seguro } from '../../core/html.js';
import { Marcha } from '../motion/marcha.js';
import { Borde, Vuelta } from '../motion/luz.js';
import { prefersReducedMotion, scheduler } from '../motion/spring.js';

/** Los muelles de la barra de Dictado: rigidez 520 y 460, con su rebote. */
export const MUELLES = {
    ancho: { duration: 0.276, bounce: 0.41 },
    alto: { duration: 0.293, bounce: 0.3 },
    recoger: { duration: 0.34, bounce: 0 },
    lado: { duration: 0.21, bounce: 0.77 },
};

export const marcaHtml = () => html`<span class="dl-marca" aria-hidden="true">
    <span class="dl-puntos">${[0, 1, 2].map(() => html`<i></i>`)}</span>
    <span class="dl-numero"><b>0</b> %</span>
    ${seguro('<svg class="dl-visto" viewBox="0 0 24 24"><path pathLength="1" d="M5.5 12.6l4.4 4.4 8.9-9.6"/></svg><svg class="dl-fallo" viewBox="0 0 24 24"><path d="M12 6v7.5M12 17.6v.3"/></svg>')}</span>`;

export class Marcador {
    #cuadro = 0;
    #antes = 0;
    #marcha = new Marcha();
    #vuelta = new Vuelta();
    #item = null;
    #dicho = -1;
    #cerrado = false;

    /**
     * `medidas()`: { ancho, alto, radio } de la pieza ahora mismo. `alCerrar`,
     * cuando la luz ha dado la vuelta entera: es el momento del visto.
     */
    constructor(el, { medidas, alCerrar = () => {}, grosor } = {}) {
        this.el = el;
        this.medidas = medidas;
        this.alCerrar = alCerrar;
        this.borde = new Borde(el, { grosor });
        this.numero = el.querySelector('.dl-numero b');
        this.puntos = [...el.querySelectorAll('.dl-puntos i')];
        this.paso = this.paso.bind(this);
    }

    get valor() { return this.#marcha.valor; }

    /** `item`: { status, percent, tramo }. */
    seguir(item) {
        this.#item = item;
        if (item.status !== 'error') this.#marcha.apuntar({ tramo: item.tramo, percent: item.percent, terminada: item.status === 'complete' });
        this.despertar();
    }

    /** Otra descarga ocupa la pieza: se empieza de cero. */
    renovar() {
        this.#marcha = new Marcha();
        this.#vuelta = new Vuelta();
        this.#dicho = -1;
        this.#cerrado = false;
    }

    /** Vuelve a pintar mientras haya algo que mover (también si cambia de tamaño). */
    despertar() {
        if (this.#cuadro) return;
        this.#antes = scheduler.now();
        this.#cuadro = scheduler.request(this.paso);
    }

    /** La pieza acaba de cambiar de tamaño: el borde va con ella en el mismo fotograma. */
    encajar() {
        this.borde.pintar({ ...this.medidas(), vuelta: this.#vuelta });
    }

    parar() {
        if (this.#cuadro) scheduler.cancel(this.#cuadro);
        this.#cuadro = 0;
    }

    #esperando() {
        const i = this.#item;
        return i.status !== 'complete' && i.status !== 'error' && this.#marcha.valor < 0.5 && (i.tramo ? i.tramo.fase === 'preparar' : !i.percent);
    }

    paso(ahora) {
        this.#cuadro = 0;
        const dt = Math.max(0, ((ahora ?? scheduler.now()) - this.#antes) / 1000) / scheduler.slow;
        this.#antes = ahora ?? scheduler.now();
        const { status } = this.#item;
        const fallo = status === 'error', calma = prefersReducedMotion();
        const esperando = this.#esperando();
        const valor = fallo ? this.#marcha.valor : this.#marcha.avanzar(calma ? 1 : dt);

        if (calma) this.#vuelta.fijar(valor / 100);
        else if (!fallo) this.#vuelta.avanzar(dt, esperando ? null : valor / 100);
        this.borde.pintar({ ...this.medidas(), vuelta: this.#vuelta });

        const n = Math.round(valor);
        if (n !== this.#dicho) { this.#dicho = n; this.numero.textContent = String(n); this.el.dispatchEvent(new CustomEvent('marcha', { detail: n })); }
        this.el.toggleAttribute('data-espera', esperando);
        if (esperando && !calma) this.#levantarPuntos();

        if (status === 'complete' && !this.#cerrado && valor >= 100 && (calma || this.#vuelta.cerrada)) {
            this.#cerrado = true;
            this.el.dataset.cerrada = '';
            this.alCerrar();
        }
        // Se pide a mano: `despertar` pondría el reloj a la hora de ahora, que en una pantalla
        // de 120 Hz va por delante de la marca del fotograma que viene, y el avance sería cero
        if (!fallo && !this.#cerrado) this.#cuadro ||= scheduler.request(this.paso);
    }

    /** Los puntos se levantan al paso de la luz. */
    #levantarPuntos() {
        const x = (this.#vuelta.fin % 1) * 4 - 0.6;
        this.puntos.forEach((p, i) => {
            const lejos = (x - i) / 0.75;
            const alza = Math.exp(-lejos * lejos);
            p.style.transform = `translateY(${(-4 * alza).toFixed(2)}px) scale(${(1 + 0.35 * alza).toFixed(3)})`;
        });
    }
}

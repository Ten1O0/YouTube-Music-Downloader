/**
 * La luz que recorre el borde de una pieza (plan 40), como la barra de Dictado:
 * da vueltas mientras no se sabe cuánto falta y, cuando se sabe, acaba la
 * vuelta y ella misma es la barra de progreso. Al terminar cierra el círculo.
 *
 * Se mide en vueltas desde el centro de arriba, en el sentido del reloj. Aquí
 * van el movimiento (`Vuelta`, puro) y el dibujo (`Borde`).
 */

const VUELTA_S = 1.55;
const COLA = 0.34;

/** Un paso de muelle sin rebote, con los pasos cortos para que no se desboque. */
function seguir(m, objetivo, rigidez, dt) {
    let queda = dt;
    const freno = 2 * Math.sqrt(rigidez);
    while (queda > 1e-6) {
        const h = Math.min(queda, 1 / 240);
        m.v += (rigidez * (objetivo - m.x) - freno * m.v) * h;
        m.x += m.v * h;
        queda -= h;
    }
}

export class Vuelta {
    #cabeza = { x: 0, v: 0 };
    #cola = { x: 0, v: 0 };
    /** La vuelta en la que empezó a contar; null mientras solo gira. */
    #desde = null;
    /** 0, una estela que se apaga; 1, un trazo entero. */
    firmeza = 0;

    get fin() { return this.#cabeza.x; }
    get inicio() { return Math.min(this.#cola.x, this.#cabeza.x); }
    get largo() { return Math.min(1, this.fin - this.inicio); }

    /** `parte`: de 0 a 1, o null mientras no se sabe. */
    avanzar(dt, parte) {
        // Si se pierde un fotograma, la luz se retrasa en vez de saltar
        const t = Math.min(dt, 1 / 30);
        if (parte === null) {
            this.#cabeza.v = 1 / VUELTA_S;
            this.#cabeza.x += t / VUELTA_S;
            seguir(this.#cola, this.#cabeza.x - COLA, 90, t);
            this.firmeza += (0 - this.firmeza) * Math.min(1, t * 8);
            return;
        }
        this.#desde ??= Math.ceil(this.#cabeza.x - 0.02);
        seguir(this.#cabeza, this.#desde + parte, 70, t);
        seguir(this.#cola, this.#desde, 60, t);
        this.firmeza += (1 - this.firmeza) * Math.min(1, t * 6);
    }

    /** ¿Ha dado la vuelta entera? */
    get cerrada() { return this.#desde !== null && this.fin - this.#desde > 0.992 && this.#cola.x > this.#desde - 0.012; }

    /** Sin movimiento (se ha pedido al sistema): directamente en su sitio. */
    fijar(parte) {
        this.#desde ??= 0;
        this.#cabeza = { x: this.#desde + (parte ?? 0), v: 0 };
        this.#cola = { x: this.#desde, v: 0 };
        this.firmeza = 1;
    }
}

const SVG = 'http://www.w3.org/2000/svg';
const TRAZOS = 12;
const LARGO = 1000;

/** El dibujo: trazos cada vez más cortos, uno sobre otro, para que la cola se apague sin juntas. */
export class Borde {
    constructor(el, { grosor = 2 } = {}) {
        this.grosor = grosor;
        this.svg = document.createElementNS(SVG, 'svg');
        this.svg.setAttribute('class', 'luz-borde');
        this.svg.setAttribute('aria-hidden', 'true');
        this.trazos = Array.from({ length: TRAZOS + 2 }, (_, i) => {
            const r = document.createElementNS(SVG, 'rect');
            r.setAttribute('pathLength', String(LARGO));
            r.setAttribute('stroke-width', String(grosor));
            r.setAttribute('class', i === 0 ? 'luz-carril' : i === 1 ? 'luz-firme' : 'luz-estela');
            this.svg.append(r);
            return r;
        });
        el.append(this.svg);
        this.medida = '';
    }

    pintar({ ancho, alto, radio, vuelta, opacidad = 1 }) {
        const g = this.grosor, w = Math.max(1, ancho - g), h = Math.max(1, alto - g);
        const r = Math.max(0, Math.min(radio - g / 2, w / 2, h / 2));
        const medida = `${w.toFixed(1)} ${h.toFixed(1)} ${r.toFixed(1)}`;
        if (medida !== this.medida) {
            this.medida = medida;
            for (const t of this.trazos) {
                for (const [k, v] of [['x', g / 2], ['y', g / 2], ['width', w], ['height', h], ['rx', r]]) t.setAttribute(k, v.toFixed(2));
            }
        }
        // El camino de un rectángulo empieza en la esquina; la luz, en el centro de arriba
        const centro = (w / 2 - r) / (2 * (w + h) - 8 * r + 2 * Math.PI * r);
        this.svg.style.opacity = String(opacidad);
        const [, firme, ...estela] = this.trazos;
        this.#trazo(firme, vuelta.inicio + centro, vuelta.largo, vuelta.firmeza);
        estela.forEach((t, i) => {
            const largo = vuelta.largo * (1 - i / estela.length);
            this.#trazo(t, vuelta.fin - largo + centro, largo, (1 - vuelta.firmeza) * (0.06 + 0.055 * i));
        });
    }

    #trazo(t, desde, largo, opacidad) {
        const visible = opacidad > 0.01 && largo > 0.002;
        t.style.visibility = visible ? '' : 'hidden';
        if (!visible) return;
        const l = Math.min(LARGO, largo * LARGO);
        t.setAttribute('stroke-dasharray', `${l.toFixed(1)} ${(LARGO - l).toFixed(1)}`);
        t.setAttribute('stroke-dashoffset', (-(desde - Math.floor(desde)) * LARGO).toFixed(1));
        t.style.opacity = opacidad.toFixed(3);
    }
}

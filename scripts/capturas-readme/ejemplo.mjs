/**
 * La música de ejemplo de las capturas del README: artistas, canciones y
 * portadas inventados. Cada artista tiene su paleta y su manera de dibujar, así
 * que sus discos se reconocen entre sí.
 */

export const ARTISTAS = [
    { nombre: 'Aurora Vela', dibujo: 'sol', colores: ['#1b1036', '#ff7a59', '#ffc56b', '#7b2d6b'] },
    { nombre: 'Paper Harbour', dibujo: 'olas', colores: ['#e8f1ee', '#16697a', '#82c0cc', '#ffa62b'] },
    { nombre: 'Los Faros', dibujo: 'arcos', colores: ['#0f2a43', '#f4d58d', '#d1495b', '#3e7cb1'] },
    { nombre: 'Static Garden', dibujo: 'puntos', colores: ['#ecff8c', '#1f3d2b', '#ff5c8a', '#4f9d69'] },
    { nombre: 'Luna Costa', dibujo: 'luna', colores: ['#2b1d3a', '#f6e7cb', '#c2456e', '#5d3a7a'] },
    { nombre: 'Cobalt Avenue', dibujo: 'barras', colores: ['#0b2fd6', '#f2f4ff', '#ff4f3a', '#071a6b'] },
    { nombre: 'Río Sur', dibujo: 'colinas', colores: ['#f9c784', '#3d5a45', '#e4572e', '#1f3a34'] },
    { nombre: 'Night Ferry Club', dibujo: 'anillos', colores: ['#0a0f1e', '#5ce1e6', '#8a4fff', '#ff6ec7'] },
    { nombre: 'Tomás Abril', dibujo: 'cuartos', colores: ['#f3e9dc', '#c8553d', '#2d4654', '#e6b655'] },
    { nombre: 'Marea Roja', dibujo: 'diagonal', colores: ['#a3001b', '#ffd9d0', '#2a0510', '#ff5a47'] },
    { nombre: 'Nébula', dibujo: 'orbitas', colores: ['#160a3b', '#4cc9f0', '#f72585', '#fef9ef'] },
    { nombre: 'Vera Holm', dibujo: 'papel', colores: ['#d9d3f0', '#6a5acd', '#f28482', '#2f2a4a'] },
];

const TITULOS = [
    'City Lights', 'High Tide', 'Lighthouse', 'Greenhouse', 'Slow Moon', 'Mile Zero', 'Fresh Water', 'Last Boat Home', 'Terracotta', 'No Brakes', 'Satellite', 'Paper Planes at Noon',
    'Endless Summer', 'Harbour Bells', 'North', 'Weeds', 'Undertow', 'Traffic, Again', 'Long Way Down', 'Neon Rain', 'April', 'Slow Burn', 'Orbit', 'Half Asleep',
    'Afterglow', 'Salt', 'Signal Fire', 'Pollen', 'Window Seat', 'Overpass', 'Wild Fennel', 'Deck Seven', 'Kitchen Radio', 'Red Flags', 'Stardust', 'Soft Landing',
];
const EN_LA_NUBE = new Set([5, 11, 13, 16, 23, 25, 28, 32, 35]);

export const CANCIONES = TITULOS.map((titulo, i) => ({
    id: `ejemplo${String(i).padStart(4, '0')}`,
    titulo, artista: ARTISTAS[i % 12].nombre, dibujo: i % 12,
    duracion: 163 + (i * 37) % 104,
    nube: EN_LA_NUBE.has(i),
}));

/** Lo que no está en la biblioteca: búsquedas, recomendadas e importadas. */
export const FUERA = [
    ['Low Season', 'Paper Harbour'], ['Quiet Hours', 'Vera Holm'], ['Blue Taxi', 'Cobalt Avenue'], ['Sleepwalker', 'Luna Costa'],
    ['Third Floor', 'Tomás Abril'], ['Night Swim', 'Night Ferry Club'], ['Ivy', 'Static Garden'], ['Compass', 'Los Faros'],
    ['Zero Gravity Bar', 'Nébula'], ['Golden Hour Traffic', 'Aurora Vela'], ['Matches', 'Marea Roja'], ['Riverbed', 'Río Sur'],
    ['Postcards', 'Paper Harbour'], ['Small Hours', 'Vera Holm'], ['Rooftop', 'Cobalt Avenue'], ['Tidal', 'Luna Costa'],
].map(([titulo, artista], i) => ({
    id: `parecida${String(i).padStart(3, '0')}`,
    titulo, artista, dibujo: ARTISTAS.findIndex((a) => a.nombre === artista), duracion: 171 + (i * 29) % 90,
}));

export const LISTAS = [
    { nombre: 'Night drive', descripcion: 'Windows down, volume up', canciones: [0, 7, 19, 22, 5, 10, 17, 34, 24, 31, 12] },
    { nombre: 'Sunday slow', canciones: [4, 11, 16, 1, 28, 23, 20, 35, 13] },
    { nombre: 'Running', canciones: [9, 21, 33, 17, 5, 29, 22] },
    { nombre: 'Cooking for friends', canciones: [8, 32, 30, 6, 20, 3, 27] },
    { nombre: 'Focus', canciones: [2, 14, 26, 1, 25] },
    { nombre: 'Summer 2026', canciones: [12, 6, 18, 24, 30, 0] },
];

// Un verso cada pocos segundos, para que en el 1:14 haya letra por encima y por debajo
export const LETRA = [
    'Under the glow of the city', 'I walk and never look back', 'and the noise becomes a song', 'whenever I hear your voice',
    'These streets know who I was', 'City lights', 'shining only for me', "don't let them fade tonight",
    'The night runs down the avenue', "and I follow, I'm in no hurry", 'City lights', 'take me where you are',
    'let the morning wait', 'a little longer', 'One more song before the bridge', 'one more light to leave behind',
    'The radio knows the way home', 'and I hum it all the time', 'City lights', 'keep the evening mine',
].map((verso, i) => { const s = 40 + i * 5; return `[${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}.00] ${verso}`; }).join('\n');

/** Se ejecuta en el navegador: { id de la canción: portada en JPEG }. */
export function dibujarPortadas({ artistas, canciones }) {
    const L = 480;
    const DIBUJOS = {
        sol(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            const y = 200 + r() * 90, radio = 105 + r() * 50, x = 170 + r() * 140;
            const deg = g.createLinearGradient(0, y - radio, 0, y + radio);
            deg.addColorStop(0, c); deg.addColorStop(1, b);
            g.fillStyle = deg; g.beginPath(); g.arc(x, y, radio, 0, 7); g.fill();
            g.fillStyle = a;
            for (let i = 0; i < 6; i++) g.fillRect(0, y + i * 22, L, 3 + i * 2.4);
            g.fillStyle = d; g.fillRect(0, y + radio * 0.86, L, L);
        },
        olas(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            g.fillStyle = d; g.beginPath(); g.arc(110 + r() * 260, 120, 46, 0, 7); g.fill();
            const f = r() * 6;
            for (let k = 0; k < 7; k++) {
                g.fillStyle = k % 2 ? c : b; g.beginPath(); g.moveTo(0, L);
                for (let x = 0; x <= L; x += 8) g.lineTo(x, 190 + k * 44 + Math.sin(x / 62 + f + k * 1.3) * 20);
                g.lineTo(L, L); g.fill();
            }
        },
        arcos(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            const x = 150 + r() * 180;
            [[210, d], [160, b], [108, c], [58, a]].forEach(([w, color]) => {
                g.fillStyle = color; g.beginPath(); g.arc(x, 250, w, Math.PI, 0); g.lineTo(x + w, L); g.lineTo(x - w, L); g.fill();
            });
        },
        puntos(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            const cx = r() * L, cy = r() * L;
            for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
                const x = 32 + i * 52, y = 32 + j * 52, e = Math.hypot(x - cx, y - cy);
                g.fillStyle = (i * 7 + j * 3) % 11 === 0 ? c : e < 210 ? b : d;
                g.beginPath(); g.arc(x, y, Math.max(5, 25 - e / 22), 0, 7); g.fill();
            }
        },
        luna(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            g.fillStyle = d; g.beginPath(); g.arc(240, 240, 190, 0, 7); g.fill();
            const x = 190 + r() * 100;
            g.fillStyle = b; g.beginPath(); g.arc(x, 225, 118, 0, 7); g.fill();
            g.fillStyle = d; g.beginPath(); g.arc(x + 40 + r() * 34, 200, 100, 0, 7); g.fill();
            g.fillStyle = c; g.fillRect(0, 372, L, 14); g.fillRect(0, 402, L, 7);
        },
        barras(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            const roja = Math.floor(r() * 8);
            for (let i = 0; i < 8; i++) { const h = 90 + r() * 320; g.fillStyle = i === roja ? c : i % 3 === 1 ? d : b; g.fillRect(i * 60 + 7, L - h, 46, h); }
        },
        colinas(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            g.fillStyle = c; g.beginPath(); g.arc(120 + r() * 240, 175, 78, 0, 7); g.fill();
            [[b, 270, 330], [d, 350, 260]].forEach(([color, y, w]) => { g.fillStyle = color; for (let i = -1; i < 3; i++) { g.beginPath(); g.ellipse(i * w * 0.8 + r() * 90, y + 190, w * 0.7, 210, 0, 0, 7); g.fill(); } });
        },
        anillos(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            const x = 120 + r() * 240, y = 120 + r() * 240;
            for (let i = 12; i > 0; i--) { g.strokeStyle = [b, c, d][i % 3]; g.lineWidth = 3 + i * 0.9; g.beginPath(); g.arc(x, y, i * 31, 0, 7); g.stroke(); }
        },
        cuartos(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            const l = L / 3;
            for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
                const giro = Math.floor(r() * 4);
                g.save(); g.translate(i * l + l / 2, j * l + l / 2); g.rotate(giro * Math.PI / 2);
                g.fillStyle = [b, c, d][Math.floor(r() * 3)]; g.beginPath(); g.moveTo(-l / 2, -l / 2); g.arc(-l / 2, -l / 2, l, 0, Math.PI / 2); g.fill(); g.restore();
            }
        },
        diagonal(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            g.save(); g.translate(240, 240); g.rotate(-0.6 - r() * 0.4);
            [b, d, c, b].forEach((color, i) => { g.fillStyle = color; g.fillRect(-500, -150 + i * 78 + r() * 20, 1000, 20 + i * 11); });
            g.restore();
        },
        orbitas(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            g.save(); g.translate(240, 240); g.rotate(r() * 3);
            for (let i = 0; i < 4; i++) { g.strokeStyle = b; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, 205, 66, i * Math.PI / 4, 0, 7); g.stroke(); }
            g.fillStyle = c; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill();
            g.fillStyle = d; g.beginPath(); g.arc(205, 0, 17, 0, 7); g.fill();
            g.restore();
        },
        papel(g, [a, b, c, d], r) {
            g.fillStyle = a; g.fillRect(0, 0, L, L);
            const x = 60 + r() * 120;
            [[b, 0, 0], [c, 88, 74], [d, 176, 150]].forEach(([color, dx, dy]) => { g.fillStyle = color; g.beginPath(); g.moveTo(x + dx - 60, 90 + dy); g.lineTo(x + dx + 190, 50 + dy); g.lineTo(x + dx + 70, 250 + dy); g.fill(); });
        },
    };
    return Object.fromEntries(canciones.map((c, n) => {
        const lienzo = document.createElement('canvas');
        lienzo.width = lienzo.height = L;
        let x = 101 + n * 7919;
        const azar = () => (x = (x * 16807) % 2147483647) / 2147483647;
        azar(); azar();
        const { dibujo, colores } = artistas[c.dibujo];
        // Cada disco, con los colores del artista en otro orden
        const vuelta = Math.floor(n / 12) % 3;
        const paleta = vuelta === 1 ? [colores[3], colores[1], colores[2], colores[0]] : vuelta === 2 ? [colores[0], colores[2], colores[1], colores[3]] : colores;
        DIBUJOS[dibujo](lienzo.getContext('2d'), paleta, azar);
        return [c.id, lienzo.toDataURL('image/jpeg', 0.9)];
    }));
}

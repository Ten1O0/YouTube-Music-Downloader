/**
 * Cómo se ve cada estilo del DJ (plan 32): sus tres colores y una forma de luz
 * propia (dj.css). Al cambiar de estilo cambia la pantalla entera, así que se
 * nota sin leer nada, también de reojo desde el soporte del coche. Pura.
 */

import { fnv1a } from '../../core/portadas-generadas.js';

const FIJOS = {
    manana: { forma: 'horizonte', colores: ['#c98a3c', '#8f4a5e', '#2d3a52'] },
    tarde: { forma: 'horizonte', colores: ['#c4572f', '#7d2f52', '#33244d'] },
    noche: { forma: 'horizonte', colores: ['#4a3f96', '#2b2a63', '#151a33'] },
    madrugada: { forma: 'horizonte', colores: ['#20566b', '#1c2f55', '#0d1424'] },
    olvidadas: { forma: 'polvo', colores: ['#8a6a3a', '#5a4030', '#2c2a1e'] },
    favoritas: { forma: 'halo', colores: ['#a8384f', '#6a2348', '#331a2b'] },
    fijas: { forma: 'focos', colores: ['#b08a3e', '#6b4a22', '#2b2114'] },
    estreno: { forma: 'halo', colores: ['#2f8f78', '#1f5a6a', '#142c33'] },
    descubrir: { forma: 'estrellas', colores: ['#2f7f9e', '#4c3a93', '#1a1a3d'] },
    tranquilo: { forma: 'ondas', colores: ['#2c6d80', '#245068', '#122430'] },
    cana: { forma: 'rayos', colores: ['#c23a2b', '#8a2350', '#2e1220'] },
    mezcla: { forma: 'focos', colores: ['#5f7a5a', '#6b5a34', '#1d2a22'] },
};

/** Para los artistas y las peticiones: el mismo color siempre para el mismo nombre. */
const POR_NOMBRE = [
    ['#a3562f', '#6d2b54', '#2b2140'],
    ['#2f7a6b', '#2d4a7c', '#1a2338'],
    ['#8b3f78', '#4a3592', '#1e1a3a'],
    ['#8f7a2e', '#7a3f2b', '#2b2318'],
    ['#2f6fa0', '#5a3b8c', '#1b2140'],
    ['#a03f4c', '#7a4a24', '#2e1c1e'],
    ['#4f7f3f', '#1f5f6a', '#16282b'],
];

export function aspectoDe(bloque) {
    const tipo = bloque?.tipo === 'hora' ? bloque.dato?.tramo : bloque?.tipo;
    if (FIJOS[tipo]) return FIJOS[tipo];
    const nombre = bloque?.dato?.clave || bloque?.dato?.texto || '';
    return { forma: bloque?.tipo === 'busqueda' ? 'focos' : 'halo', colores: POR_NOMBRE[fnv1a(nombre) % POR_NOMBRE.length] };
}

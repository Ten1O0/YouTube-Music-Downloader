/** Las dos vistas de las descargas, en un solo trozo que se carga con la primera. */
import { createBannerView } from './banners.js';
import { createIslandView } from './isla.js';
import './gestos.js';

export const vistasDescargas = { createIslandView, createBannerView };

/**
 * Las canciones de la nube que entraron con una lista (plan 42).
 *
 * Al añadir una lista de YouTube, sus canciones sin descargar entran también en
 * la biblioteca. Si la lista se borra, se van con ella: nadie las eligió una a
 * una. Las de antes de este cambio se quedaron: la barra de la nube ofrece
 * quitarlas, y se puede deshacer.
 *
 * Nunca se toca lo descargado, lo que está en otra lista ni lo favorito.
 */

import { i18n } from '../../i18n/language-manager.js';
import { auth } from '../auth.js';
import { FavoritesModule } from '../favorites/store.js';
import { getLocalHistory } from '../history.js';
import { LibraryModule } from '../library/library.js';
import { getPlaylists } from '../playlists/store.js';
import { TEXTOS_SUELTAS, cancionesSueltas, seVanConLista } from './sin-lista.js';

export function textoSueltas(clave, n = 0) {
    const de = (TEXTOS_SUELTAS[i18n.currentLang] ?? TEXTOS_SUELTAS.es)[clave];
    return typeof de === 'string' ? de : de[n === 1 ? 'one' : 'other'].replace('{n}', n);
}

export const deLaLista = async (lista, quedan) => seVanConLista(lista, {
    biblioteca: await LibraryModule.getLibrary(), quedan, esFavorita: (id) => FavoritesModule.isFavorite(id),
});

/** La línea de la barra de la nube: cuántas hay sueltas, y quitarlas. */
export async function pintarSueltas(barra) {
    const historial = [...await getLocalHistory(), ...(auth._serverHistoryCache ?? [])];
    // Con sesión, sin el historial de la cuenta no se sabe si están descargadas en otro sitio
    const seSabe = !auth.isLoggedIn() || auth._serverHistoryCache;
    const sueltas = seSabe ? cancionesSueltas({
        biblioteca: await LibraryModule.getLibrary(), listas: await getPlaylists(),
        esFavorita: (id) => FavoritesModule.isFavorite(id), descargadas: new Set(historial.map((h) => h?.id)),
    }) : [];
    let linea = document.getElementById('nubeSueltas');
    if (!sueltas.length) { linea?.remove(); return; }
    if (!linea) {
        linea = document.createElement('div');
        linea.id = 'nubeSueltas';
        linea.className = 'nube-sueltas';
        const cuantas = document.createElement('span'), boton = document.createElement('button');
        boton.type = 'button';
        linea.append(cuantas, boton);
        barra.after(linea);
    }
    linea.firstChild.textContent = textoSueltas('hay', sueltas.length);
    linea.lastChild.textContent = textoSueltas('quitar');
    linea.lastChild.onclick = async () => {
        const { borrarDeBibliotecaConDeshacer } = await import('../seleccion/acciones.js');
        await borrarDeBibliotecaConDeshacer(sueltas.map((s) => s.src), { soloNube: true });
    };
}

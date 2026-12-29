# 46 · La app se llama Disco

**Origen:** petición del usuario (2026-12-29) · **Prioridad:** 🟡 Medio
**Estado:** hecho en local · pendiente de aprobar y publicar

El icono era una foto y el nombre describía lo que hace, no quién es. Ahora se llama **Disco**: el logo es
«DISCO» en mayúsculas y la última letra es un disco que habla, el bocadillo del DJ con los surcos de colores de
«Tu año en la música». Su fondo es el amarillo de esa sección, `#FFC421`.

- Sobre amarillo o claro, las letras y el disco van en negro.
- Dentro de la app, que es oscura, las letras y el borde del disco van en amarillo.
- Donde Android solo admite un color (la notificación y el icono temático), la silueta del DJ sin surcos.

La primera versión, el mismo día, era el dibujo del DJ sobre crema.

## El color de la app

El acento era crema y ahora es el amarillo del logo, `--accent-gold: #FFC421`: botones, sección activa, enlaces y
barras de progreso. Llama más, así que los iconos que solo acompañan pasan a gris claro (`--icono`): los de las filas
de Ajustes y Añadir, y las flechas de descarga de las recomendadas y de cada canción en la nube.

## Dónde se ve

- El icono de la app (también el temático de Android 13), la pantalla de arranque y la notificación.
- En el móvil, el título de Inicio es el logo, también en la cápsula de cristal que queda al bajar. En el
  ordenador está en la barra lateral, así que el título sigue diciendo «Inicio». En el coche no cambia nada.
- En la barra del reproductor, la marca del DJ lleva la palabra: la silueta sola se confunde con el logo de la app.
- La página de descarga, la de privacidad y la tarjeta al compartir el enlace.
- Los ficheros que se guardan: `disco-copia-….json` y `disco-2026.png`.

`node scripts/marca.mjs` genera todos los iconos. `test_marca.mjs` comprueba que el logo es el mismo en todas partes.

## Lo que conserva el nombre antiguo, a propósito

Cambiarlo rompería lo que la gente ya tiene:

| Qué | Por qué |
|---|---|
| `es.dannarita.music` y la clave de firma | Sin ellos, la APK nueva sería otra app y no actualizaría la instalada |
| `Documents/YTMusic` y `YTMusicDB` | Ahí están las canciones y la biblioteca |
| El formato `music-downloader` de las copias | Las copias ya guardadas tienen que poder volver a entrar |
| La dirección web y el repositorio | No forman parte de este cambio |
| Las novedades de versiones pasadas | Cuentan lo que era entonces |

## Al publicar

Las novedades de la versión tienen que decir que Music Downloader ahora es Disco: el icono cambia en el móvil sin
que nadie lo toque. Hay otras apps de música que se llaman Disco; no se ha mirado el registro de marcas.

# 42 · Descargas y nube en el móvil: ocho arreglos

**Origen:** petición del usuario (2026-12-28), con la 2.9.0 en su móvil · **Prioridad:** 🔴 Crítico
**Estado:** hecho · desplegado (2.9.1) el 2026-12-28, probado antes en el móvil del usuario · sigue a los planes 40 y 41

## 1. La animación solo se movía al deslizar

`Marcador.despertar()` ponía el reloj a la hora de *ahora* en cada fotograma. En una pantalla de
120 Hz, la marca del fotograma siguiente puede ser anterior a esa hora: el tiempo transcurrido salía
cero y el avance se quedaba quieto. Al deslizar, los fotogramas se alargan y volvía a moverse.
Ahora cada fotograma cuenta desde la marca del anterior. Prueba: recorrido 210.

En el móvil del usuario (vivo, Android 17), con una descarga simulada de 9 s y sin tocar la pantalla:
con el código de la 2.9.0 se quedaba en 0 %; con el arreglo llega solo al 71 %.

## 2. Una canción parecían dos

**Al abrir la píldora.** La cabecera enseñaba la canción y la lista de debajo la repetía. Con una
sola ya no hay lista: la X para cancelar va en la cabecera. Un lote enseña debajo solo lo que se
está bajando. Con varias, una fila por canción. Prueba: recorrido 215 y `test_avisos_lote.mjs`.

**Al repetir una que falló.** El intento fallido seguía 2,4 s a la vista y la
píldora decía «2 descargas». Ahora se retira al repetirla, y con alguna en marcha solo se cuentan
esas. Prueba: recorrido 211.

## 3. Las descargas con datos móviles no funcionaban

YouTube bloquea las dos salidas de siempre (casa y VPS), y la del móvil fallaba por cosas nuestras:

- **El enlace se cortaba en subidas lentas.** Podía haber 512 KB de camino por conexión y la
  respuesta a los latidos esperaba detrás; a los 20 s se daba por muerto (`keepalive ping timeout`,
  lo mismo que dejó el móvil en el registro). Ahora hay 128 KB como mucho, y se corta solo si el
  móvil lleva 60 s callado con algo a medias. Una app anterior también lo nota: el servidor le
  devuelve menos crédito. La nueva dice con cuánto empieza (`X-Ventana`).
- **La lectura del vídeo se cortaba a los 15 s** y se empezaba de cero. Por un móvil son 60, en
  segundo plano.
- **Escuchar desde la nube no salía por el móvil**, solo descargar. Ahora también.
- **Una descarga cancelada no acababa nunca:** la app seguía preguntando por ella cada segundo y no
  dejaba volver a pedirla. Prueba: recorrido 212.
- **La clave del enlace salía en el registro** si la lectura tardaba. Ya no. Cada enlace deja una
  línea con cuánto pasó y por qué se cerró, sin decir de quién.

Con un móvil simulado que sube a 45 KB/s, tres conexiones de 700 KB: antes llegaba una y el enlace se
cortaba a los 40 s; ahora llegan las tres.

En el móvil del usuario, con datos móviles (2026-12-28): dos canciones descargadas enteras, 6-7 s cada
una, y una tercera rechazada por YouTube al pedir el audio (`HTTP Error 403`), que no se reintentaba.
Ahora se lee el vídeo otra vez por el móvil, a los 2 y a los 5 s (`PAUSAS_RECHAZO`), y si tampoco va
se sigue por las salidas de siempre. El rechazo es pasajero y no depende de la IP: con la misma
dirección, una canción rechazada dos veces seguidas a las 15:29 bajó a las 15:31. Por la tarde
bajaron 5 de 6 a la primera ronda, todavía sin las pausas.

## 4. Al borrar una lista, sus canciones de la nube se quedaban

Al añadir una lista de YouTube, lo que no se descarga entra también en la biblioteca. Al borrarla:

- **Se van** las que solo estaban en la nube, y vuelven con «Deshacer».
- **Se quedan** las descargadas, las favoritas y las que están en otra lista.
- **En otro dispositivo donde estén descargadas, también se quedan.** Antes, cualquier borrado de la
  cuenta borraba el audio en todos. Este viaja marcado (`soloNube`, columna `solo_nube`). Una app
  anterior a este cambio no conoce la marca.

Para las que quedaron de listas borradas antes, la barra de la nube dice cuántas no están en ninguna
playlist y ofrece quitarlas, con «Deshacer». No cuenta las que alguna vez se descargaron.
Pruebas: recorridos 213 y 214, `test_sueltas.mjs`, `test_sync.py`.

## 5. La píldora, alineada con la cabecera

Medía 36 px con el centro 7 px por encima del engranaje. Recogida mide ahora 46 px, como él, a su
altura y a 8 px. El sitio lo calcula `ui/descargas/hueco.js` en cada pantalla:

- Si el título deja sitio, la píldora con carátula y número (116 px).
- Si no («Añadir música»), un círculo como el engranaje, con el número sobre la carátula.
- En el reproductor y el DJ, siempre el círculo: su cabecera va centrada.
- En Ajustes, donde no hay engranaje, ocupa su sitio.

Los títulos que salen al bajar se recortan antes de llegar a ella (`--hueco-pildora`).
Prueba: recorrido 215, a 390 y 360 px.

## 6. Escuchar un trozo en las listas no sonaba

En las filas de la nube solo se probaba el reproductor incrustado de YouTube. En la app, medido en el
móvil del usuario, no sonó con ninguno de seis vídeos, ni con el de muestra de YouTube. En la web, casi
ningún vídeo oficial se deja incrustar.

Ahora se prueba antes la muestra de 30 s del catálogo público de Apple Music
(`features/nube/fragmento.js`), también en la búsqueda y las recomendadas: en ese móvil sonó en
0,5-1 s, sin pedir nada a YouTube. Solo vale si es la misma canción (reglas de `import/score.js`); si
no hay una segura, se sigue como antes. El dispositivo le manda a Apple el artista y el título: está
en la página de privacidad. Pruebas: recorrido 216 y `test_fragmento.mjs`.

## 7. Descargar desde una lista sin ponerla a sonar

Cada canción de la nube de una lista lleva un botón de descargar junto al corazón. La nube pequeña ya
la descargaba, pero no se veía que fuera un botón. Prueba: recorrido 216.

## 8. La píldora de la barra de abajo se salía al ir a «Añadir»

Al moverse se estira (`scale`), y con la posición en `transform` el estirón la multiplicaba también:
nada junto a «Inicio» y mucho en la última pestaña. La posición va ahora en `translate`. A 360 px,
hacia «Añadir» se pasaba de su sitio hasta 53 px y 47 fuera de la barra; ahora 4 px en los dos
sentidos, sin salirse. Lo mismo, más leve, en los avisos del ordenador. Prueba: recorrido 217.

## Al desplegar

- El servidor solo: ya mejora el enlace con la 2.9.0 instalada. Añade la columna al arrancar.
- Lo demás necesita web y APK nuevas.

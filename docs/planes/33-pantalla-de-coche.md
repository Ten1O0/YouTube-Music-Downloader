# 33 · Una pantalla para el coche

**Origen:** petición del usuario (2026-12-24): los botones del coche eran pequeños,
sobre todo los del menú lateral, y conducir no deja mirar la pantalla con calma.
**Estado:** hecho · desplegado en la 2.6.0 (2026-12-24)

## Dónde se ve

- El móvil tumbado en el soporte y las radios con Android que abren nuestra app.
- **En Android Auto no:** esa pantalla la dibuja Google con nuestro catálogo (plan 30).

Se activa sola en horizontal, desde 600 px de ancho y hasta 560 px de alto (640 si
es táctil: las radios de 1024×600). Abrir el teclado no la quita ni la pone.

## Las reglas

- **El mismo diseño que en el móvil**, algo más grande: portadas en cuadrícula,
  títulos, la lista con su carátula y el mini reproductor flotando.
- **Lo que se pulsa mide al menos 56 px** a 800×480 (60 a 1024×600, 52 en el móvil
  tumbado). La pausa y los saltos son mayores en el reproductor y en el DJ.
- **Se dibuja pequeño, se toca grande:** la píldora del menú mide 60×34, pero
  responde toda su celda, de 92×94.
- **Siempre en el mismo sitio:** las secciones a la izquierda, lo que suena abajo.

**Se probó con 76 px**, el mínimo que
[pide Google para el coche](https://developers.google.com/cars/design/android-auto/design-system/sizing).
Al usuario le pareció demasiado grande y que se perdía el diseño: pidió un punto
medio con la primera versión, que iba de 28 a 56 px. Esa guía no obliga aquí: esta
pantalla no pasa por Android Auto.

## Qué cambia (a 800×480)

| Vista | Antes | Ahora |
|---|---|---|
| Menú lateral | botones de 41 px, con sesión y logo | cinco secciones a lo alto de la pantalla |
| Mini reproductor | siete controles de 34-38 px | favorita, anterior, pausa y siguiente, de 56 |
| Filas de canciones | 64 px, botones de 28 | 68 px, botones de 56 |
| Inicio | tarjeta del DJ y listas, una debajo de otra | al lado; toda la tarjeta pone el DJ |
| Una lista | portada grande encima, recomendadas antes que las canciones | carátula, nombre y botones juntos; las recomendadas, al final |
| Reproductor | botones de 32-56 | pausa de 76, saltos de 64, el resto de 56 |
| Cola | botones de 15 | botones de 56, filas de 62 |
| DJ | campo de texto a la vista | pausa de 72, saltos de 62, y un botón para escribir |
| Ajustes | dos columnas en las anchas | una lista o un panel, a todo el ancho |

- **Tras «Más», solo en la biblioteca:** «Tus datos», importar, añadir a una lista
  y borrar. Al cambiar de vista se recoge solo.
- **No salen:** el visualizador, el volumen (lo lleva el coche) y, en el mini
  reproductor, aleatorio y repetir, que están en el completo.
- **El micrófono del DJ** (plan 32, fase 3) irá en el sitio del botón de escribir.

## Cómo está hecho

- `ui/pantalla-coche.js` y `.css`: todo bajo `:root[data-coche]`. Se cargan aparte y
  solo en estas pantallas: en el arranque normal no pesan.
- Sustituyen a `ui/apaisado.css` (plan 30) y al bloque del DJ para pantallas bajas.

## Pruebas

- Recorridos 178 a 181. El 179 recorre once vistas en cuatro pantallas y falla si
  algo que se pulsa no llega al mínimo o la página se sale de lado.
- **Sin comprobar:** una radio de verdad y el móvil en un coche en marcha.

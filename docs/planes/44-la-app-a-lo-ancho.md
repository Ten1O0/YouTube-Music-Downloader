# 44 · La app a lo ancho: del portátil de 11" al monitor de 27"

**Origen:** petición del usuario (2026-12-28), con una captura de la web a 2560 px · **Prioridad:** 🟡 Medio
**Estado:** hecho en local · sin desplegar · falta el visto bueno del usuario

En el ordenador todas las secciones se quedaban en una columna de 880 px. En un monitor de 27" sobraba
más de la mitad de la pantalla.

## La idea

El contenido usa el ancho que hay y empieza siempre en el mismo borde. Al crecer la ventana hay **más
columnas, no filas más largas**.

| Ancho | Qué cambia |
|---|---|
| 768–999 (tableta de pie) | Los accesos de Inicio, de dos en dos |
| desde 1200 (portátil) | El año y el DJ, lado a lado; los seis carteles a la vista; Añadir en dos columnas |
| desde 1500 | Barra lateral más ancha; las listas, como una tabla (título y artista); Ajustes en columnas; reproductor más grande |
| desde 1700 (monitor) | Inicio en mosaico: accesos y año a la izquierda, el DJ al lado; «Para descubrir» junto a los carteles |
| desde 2200 (27") | La letra, un 12,5 % mayor; hasta diez playlists por fila |

El tope es de 3000 px de contenido; más allá se centra.

## Dónde está

- `frontend/src/ui/ancho.css`: lo común (márgenes, biblioteca, playlists, Añadir, Ajustes, reproductor).
- `inicio.css`, «A lo ancho»: el mosaico de Inicio. `dj/portada.css`: la página del DJ.
- `--barra`: el ancho de la barra lateral. Antes eran 240 px escritos en siete sitios.
- La pantalla del coche no entra en nada de esto: todas las reglas llevan `:root:not([data-coche])`.

## Decisiones

- **Funciona con lo que haya.** Sin la franja del año (desde el 7 de enero), el DJ se recoge a la altura
  de los accesos. Con cinco playlists, las cinco llenan la fila.
- **En Añadir, los favoritos salen desplegados** desde 1200 px; el historial, solo si tiene algo. Al lado
  de la búsqueda hay sitio y plegados dejaban media pantalla vacía.
- **Ajustes y Añadir dejan libre la parte de abajo** en un monitor. Tienen poco que enseñar, y estirarlo
  no lo mejoraba.

## La tarjeta del DJ en el móvil

De la misma tanda, pedida tras probar el plan 43: la fila de estilos que se deslizaba junto al micrófono
no se entendía. Ahora hay un campo, «Escríbele o háblale», y el micrófono a la derecha. Con algo escrito,
el micrófono pasa a ser «enviar». Los estilos siguen en la página del DJ. En el coche solo sale «Háblale».

Pruebas: recorrido 221 (la tarjeta) y 222 (ocho tamaños, de 820 a 3440 px: nada se sale, no sobra hueco
a los lados y el disco no pisa el título).

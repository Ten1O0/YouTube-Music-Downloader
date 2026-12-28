# 40 · Animaciones con peso, empezando por las descargas

**Origen:** petición del usuario (2026-12-27) · **Prioridad:** 🟠 Alto
**Estado:** hecho · desplegado (2.9.0) el 2026-12-28, con el visto bueno sobre la maqueta

El usuario quiere en toda la app la forma de moverse de su aplicación de dictado: una sola
pieza que cambia de forma, muelles en lugar de tiempos fijos y luz para lo que está en marcha.

## Qué fallaba

La descarga saltaba de 0 a 50 y de 50 a 100. El servidor solo contaba el principio y el final,
y la app daba por acabada la canción antes de terminar de guardarla.

## Qué cambia

- **El porcentaje es el de verdad:** lo que lleva bajado el servidor y, después, lo que lleva
  guardado el dispositivo. El número recorre todos los valores (`ui/motion/marcha.js`) y
  «Descargada» solo sale con la canción ya guardada.
- **El aviso de descarga** es una sola pieza que crece y se encoge. Su borde marca el avance, una
  luz lo recorre mientras se espera y al acabar se cierra en un visto (`ui/descargas/`).
- **La nube de cada canción** se va llenando en su fila, tanto suelta como en un lote.
- **Hablar con el DJ:** nueve barras que siguen la voz, respiran en silencio y se recogen en una luz
  mientras busca (`features/dj/voz.js`).
- **El resto:** la marca de la pestaña se estira al cambiar, el corazón late al pulsarlo, todas las
  esperas laten igual y las curvas antiguas pasan a muelles.
- Se borró el confeti (`ui/celebration.js`), que ya no se veía.

Con «reducir movimiento» activado no hay recorridos: cambian los números y los colores.

## Comprobado

Recorridos 206 (del 0 al 100 en móvil y ordenador, sin saltos de más de un punto) y 208 (una bien y
otra mal: se enseña la que falló). **Falta un móvil y un coche reales.**

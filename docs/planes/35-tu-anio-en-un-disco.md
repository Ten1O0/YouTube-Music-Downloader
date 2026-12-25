# 35 · Tu año en un disco

> **Estado:** desplegado en la 2.8.0 (2026-12-25).
> **Origen:** el usuario encontraba los paneles de «Tu año en música» (plan 17) aburridos y con
> textos cortados. Aprobó la maqueta con el disco.

## 1. La idea

El año es un disco grabado con lo que has puesto: cada vuelta es una semana y cada trozo de
surco, un día. Más grueso, más música; el color es el del artista de ese día. No hay dos iguales.

La historia es una cámara que recorre siempre ese mismo disco:

| Pantalla | Qué pasa |
|---|---|
| Abre | Se mantiene pulsado y el año se graba delante de ti |
| Tiempo | Las horas del año, y hasta qué fecha habrías llegado de un tirón |
| Primera | Con qué canción empezó el año; suena si la tienes descargada |
| Canción | Se adivina cuál es entre tres, y brillan los días en que sonó |
| Artista | Sus días, y el mes que fue vuestro |
| Carrera | Los cinco primeros adelantándose mes a mes |
| Horas | Se pasa el dedo por el día y el disco es el sol o la luna |
| Récord | El día con más música, hora a hora |
| Animal | Uno de ocho, según noche, fidelidad y fin de semana; sus ojos son tu disco |
| Final | Se toca un surco para ver qué sonó ese día, y se comparte |

Las que no tendrían nada que contar no salen. Con poca música, dice cuánto falta.

## 2. Decisiones

- **No avanza sola:** en varias pantallas se juega.
- **Ningún texto se corta:** la letra (Anybody, licencia OFL) es de ancho variable y cada línea
  se estira o se estrecha hasta llenar su hueco (`letras.js`).
- **Seis idiomas**, con los plurales y las fechas de `Intl`. Los textos se cargan al abrirla.
- **Solo suenan las descargadas:** una de la nube gastaría del límite del día (plan 36).
- **Compartir:** imagen de 1080 × 1920 o vídeo de 6 s del disco girando. No lleva correo, foto
  ni carátulas. El vídeo solo se ofrece donde se puede grabar en H.264, el formato que aceptan
  las demás apps.
- **En Android** sale por la ventana de compartir del sistema (`CompartirPlugin.java`), que solo
  puede entregar ficheros de su carpeta de la caché.
- **«Atrás» la cierra**; antes salía de la vista.
- Con «Reducir movimiento», el disco no gira y la cámara salta.

## 3. Cuándo se ve

Como antes: la tarjeta del Inicio, del 1 al 23 de diciembre; y todo el año en Ajustes → Tus datos →
«Tu año hasta ahora».

Código: `frontend/src/features/wrapped/`. Todo se carga al abrirla, no al arrancar la app.

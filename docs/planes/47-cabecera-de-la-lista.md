# 47 · La cabecera de una lista, sin cortes y en su sitio

**Origen:** petición del usuario, con captura de su móvil (2026-12-29) · **Prioridad:** 🟢 Bajo
**Estado:** hecho en local · pendiente de aprobar y publicar

En el móvil, el color de la portada empezaba en una línea recta a media altura y la flecha de volver quedaba
54 px por debajo del engranaje. La causa era la misma: la cabecera flota, el contenido le deja 74 px libres
por encima, y ni la flecha ni el fondo contaban con ese hueco.

- La flecha va a la altura del engranaje y mide lo mismo. La portada y lo demás suben con ella.
- El fondo llega al borde de arriba y nace del color de la app. En la APK, encima está la barra de estado, que es
  lisa: con el color entero desde el borde, el corte habría vuelto unos píxeles más arriba.
- La flecha de la página de un artista tenía el mismo desajuste y va igual.

En el ordenador y en la pantalla del coche no cambia nada. Recorrido 225.

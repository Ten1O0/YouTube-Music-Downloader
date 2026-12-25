# 31 — Un Inicio de verdad, y los Ajustes por temas

**Estado:** hecho · desplegado en la 2.6.0 (2026-12-24) · pedido por el usuario el 2026-12-24 · **Prioridad:** 🟠 Alto · **Depende de:** 24 (listas), 29 (la nube)

> El usuario: la pantalla principal no debería ser la de descargar, sino una con
> tus canciones, tus listas, recomendaciones y el DJ, como en Spotify. Descargar
> pasa a ser una pestaña más. Los Ajustes sobran abajo: van a un engranaje arriba
> a la derecha, con el idioma dentro, y partidos en paneles en vez de una lista
> infinita. Aprobó la maqueta el 2026-12-24.

---

## 1. Qué se ha hecho

- **T1 · Cuatro pestañas más grandes:** Inicio, Biblioteca, Playlists y Añadir.
  La barra pasa de 58 a 72 px. Biblioteca y Playlists siguen separadas: juntas
  costaban un toque más para llegar a una lista.
- **T2 · Inicio** (`features/inicio/`): accesos rápidos, la tarjeta del DJ, lo
  último que has puesto, para descubrir, tus playlists y lo que hace tiempo que
  no pones. Sale todo de lo guardado en el dispositivo, así que se ve sin
  conexión. «Para descubrir» pide a la nube dos mezclas una vez al día. Una
  sección sin bastante que enseñar no sale.
- **T3 · Añadir:** la pantalla de siempre, con traer listas de otra app y
  ficheros del dispositivo a la vista.
- **T4 · Ajustes** (`features/ajustes/`): Cuenta, Reproducción, DJ y radio,
  Descargas, Tus datos, Idioma y Aplicación. Cada fila resume lo que tiene
  puesto. En pantallas de 960 px o más, la lista y el panel van juntos.
- **T5 · Atrás vuelve a donde se estaba:** una lista abierta en Inicio vuelve a
  Inicio, y Ajustes, a la pantalla desde la que se abrió.

## 2. Fallos encontrados por el camino

- **El trabajo de fondo se paraba en la web.** El título que se encoge al bajar
  es una animación que el navegador da siempre por «en marcha», y el
  planificador (`ui/tareas.js`) esperaba a que acabara. Mientras
  estabas en Biblioteca o Playlists, lo que va en segundo plano se quedaba en
  la cola. En la APK no pasaba.
- **«Seguir después de otro audio» estaba en la cola** y no en los ajustes
  (error del plan 30). Ahora está en Ajustes → Reproducción.
- **Al recargar, atrás iba a la vista de antes** de recargar.

## 3. Pruebas

- `test/frontend/test_inicio.mjs`: qué sale en cada sección, los textos en seis
  idiomas y el planificador.
- Recorridos 173, 174 y 177, y los de Ajustes adaptados (7, 80, 89, 90…).
- Las capturas de referencia se han rehecho: cambian la barra, la cabecera y
  la barra lateral, y con ellas casi todas.
- La batería de navegador se puede repartir en varias partes a la vez
  (`E2E_PUERTO`, ver `playwright.config.js`).

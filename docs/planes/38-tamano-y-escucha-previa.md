# 38 · Cuánto ocupa lo que falta y escuchar un trozo

**Origen:** petición del usuario (2026-12-27) · **Prioridad:** 🟡 Medio
**Estado:** hecho · desplegado (2.9.0) el 2026-12-28 · falta oír la escucha previa en un móvil real

## Cuánto ocupa

- **Dónde:** en cada canción de la nube, junto al artista (biblioteca y listas); junto a
  «Descargar las que faltan» (biblioteca, listas y Ajustes), y al elegir canciones de una
  lista de YouTube.
- **Es una estimación, sin preguntar a YouTube** (`core/peso.js`): la duración por unos
  16 KB por segundo, más cerca de 1 MB de carátula. Salió de 19 descargas reales: ninguna
  se desvía más de 1,5 MB. Por eso se redondea y lleva «~».
- **Si cabe:** en la APK, el espacio libre real (`EspacioPlugin.java`, sin permisos). En la
  web el navegador no dice cuánto disco queda, así que solo se avisa si no va a caber.

## Escuchar un trozo

- **Dónde:** sobre la carátula de las canciones de la nube, en la biblioteca, en las listas
  y en las «Playlists para ti». En la pantalla de coche no sale.
- **Solo con el reproductor de YouTube**, que carga en el dispositivo y no gasta descargas.
  Si YouTube no deja, o no suena en 8 segundos, se dice. En la búsqueda sigue como estaba:
  ahí, si no deja, se baja a la caché.
- **Sin comprobar en un móvil real.** En el Mac sonaron 4 de 4. En el emulador, 0 de 10: su
  navegador interno es de 2023 (el 113) y el reproductor de YouTube no llega a cargar.

De paso: la nubecita de las filas salía como un cuadrado en móviles con el navegador interno
anterior al 120. Le faltaba `-webkit-mask`.

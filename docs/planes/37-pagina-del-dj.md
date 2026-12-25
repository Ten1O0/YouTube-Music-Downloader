# 37 · La página del DJ y su logo

> **Estado:** desplegado en la 2.8.0 (2026-12-25).
> **Origen:** el usuario quería que el DJ tuviera su propia portada, como en Spotify, y saber de un
> vistazo si lo que suena lo pone el DJ.

## 1. La página

Se abre al tocar la tarjeta del DJ en Inicio. El botón de reproducir de la tarjeta sigue poniéndolo
al momento.

- **Portada:** el disco del DJ en grande, con la luz del estilo. Con el DJ puesto gira, y su
  etiqueta es la carátula de lo que suena.
- **Botones:** Poner el DJ (o Volver al DJ), Háblale y el campo para pedirle algo.
- **Por dónde empieza:** cinco estilos, cada uno con su luz.
- **O por alguien que te guste:** tus artistas más escuchados.

Es una vista más (`djView`), con el mini reproductor y la barra de abajo. Al ponerlo se abre la
pantalla de lo que suena (plan 32) y «atrás» vuelve a la página.

## 2. El logo

Un disco con forma de bocadillo: el disco que habla. Está en la tarjeta, en las dos pantallas del
DJ y en el reproductor. `dj/logo.js`.

## 3. La marca en el reproductor

Si la canción la pone el DJ, su logo sale sobre la carátula, en la pantalla completa, y junto al
artista, en la barra. Lleva los colores del estilo. Encima se lee «Reproduciendo desde: DJ», y al
tocar la marca se vuelve al DJ. Una canción añadida a mano con «a continuación» no la lleva.

El reproductor no carga el DJ para saberlo: se lo pregunta a `player/dj-puente.js`.

## 4. De paso

En los móviles con un WebView antiguo, una etiqueta tapaba el título de Inicio. Medía el título
contra la lista, y esos WebView no cuentan su relleno. Ahora se mide contra la ventana.

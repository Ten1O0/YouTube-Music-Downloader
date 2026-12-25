# 30 — La música vuelve sola, y el coche funciona

**Estado:** hecho · desplegado en la 2.6.0 (2026-12-24) · pedido por el usuario el 2026-12-24 · **Prioridad:** 🟠 Alto · **Depende de:** 16 (radio)

> El usuario: «si está escuchando música y luego se va a YouTube y pulsa en
> algún vídeo, la música se para, lo cual está bien. Pero al parar el vídeo la
> música no vuelve a empezar». Y: «hay veces que la aplicación no funciona al
> conectarse al coche, por Android Auto, por Apple CarPlay o por Bluetooth».
> Pide revisar la conexión sea cual sea el método, ver la interfaz en pantallas
> de coche y comprobar los botones del volante.

---

## 1. Lo que pasaba (reproducido con la 2.5.1)

- **C1 · La música no volvía.** YouTube pide el audio «para siempre» y Android
  no avisa cuando acaba. Con un corte temporal (llamada, GPS) sí avisa, y ahí
  siempre volvió.
- **C2 · App quitada de recientes.** La notificación y la sesión seguían vivas
  diciendo «sonando», sin sonido, y los botones no hacían nada. Es lo que más
  encaja con «a veces no funciona en el coche».
- **C3 · Botón del coche con la app cerrada.** No pasaba nada.
- **C4 · Bluetooth cortado.** La música seguía por el altavoz del móvil.
- **C5 · Android Auto.** La app no estaba declarada: no podía salir.
- **C6 · Pantallas bajas y anchas.** En 800×480 y 1280×480, y con el móvil
  tumbado, los botones del reproductor quedaban fuera de la pantalla.

## 2. Qué se ha hecho

- **T1 · Sesión propia.** `MusicaService` + `SesionPlugin` sustituyen a
  `@jofr/capacitor-media-session` y a `scripts/parchear-plugins.mjs`. Lleva la
  sesión, la notificación, los botones y el catálogo del coche.
- **T2 · Volver tras otra app (C1).** `VigiaAudio` mira si queda algo sonando y
  sigue tras 3 s de silencio. No vuelve si el usuario pausó, si se cortó el
  Bluetooth o si han pasado más de 30 min. Ajuste «reanudar», encendido.
- **T3 · Con la app cerrada (C2, C3).** `Reproductor` toca las descargadas desde
  la cola guardada (`ColaGuardada`). Al abrir la app, la web sigue en la misma
  canción y segundo. Quitar la app de recientes para la música del todo.
- **T4 · Bluetooth (C4).** Al cortarse, pausa, y no vuelve sola.
- **T5 · Android Auto y coches con Android (C5).** `Catalogo`: listas,
  canciones, artistas, favoritas, aleatorio y búsqueda por voz. Las carátulas
  salen de `CaratulasProvider`, que solo da imágenes. El catálogo solo se enseña
  a apps del sistema y a Android Auto.
- **T6 · Pantallas bajas (C6).** Rehecho en el [plan 33](33-pantalla-de-coche.md). Era `ui/apaisado.css`: carátula a la izquierda y
  controles a la derecha. Se carga con `ambiente.js`, fuera del arranque.
- **T7 · iPhone.** Ya no se registran los saltos de 10 s, que en iOS ocupan el
  sitio de anterior y siguiente. **Sin probar en un iPhone.**

## 3. Límites

- **Android Auto y las APK de fuera de Play.** Hay que activarlo una vez en cada
  móvil: ver «Android Auto» en `mobile/README.md`.
- **CarPlay.** Sin app nativa de iOS solo hay «Ahora suena» con sus botones. Una
  biblioteca en CarPlay exige una app nativa y el permiso de Apple.
- **iPhone y web:** el navegador no avisa cuando acaba el audio de otra app, así
  que ahí la música no puede volver sola.
- **Con la app cerrada** solo suenan las descargadas, sin fundidos ni radio.

## 4. Comprobado (2026-12-24, emuladores)

| Qué | Resultado |
|---|---|
| YouTube real: vídeo, pausa del vídeo | vuelve en unos 3 s, por donde iba |
| Otra app acaba, con nuestra app abierta y cerrada | vuelve |
| Pausa del usuario antes o durante; ajuste apagado | no vuelve |
| Corte temporal y bajada de volumen | como antes |
| Corte de Bluetooth simulado, app abierta y cerrada | pausa y no vuelve |
| Volante: siguiente, anterior, pausa, seguir, app cerrada | bien |
| Coche con Android: pestañas, carátulas, favoritas, voz | bien |
| 800×480, 1280×480, 1024×600 y móvil tumbado | botones a la vista |
| APK con R8 en el coche | bien; `releases/` sin tocar |

**Sin comprobar:** un coche real, Android Auto real, un Bluetooth real, un iPhone.

## 5. Pruebas

- `test/frontend/test_coche.mjs` (nuevo), `test_sesion_multimedia.mjs`,
  `test_visualizador.mjs`.

# 41 · Las descargas de la app salen por el móvil

**Origen:** petición del usuario (2026-12-27) · **Prioridad:** 🔴 Crítico
**Estado:** publicado (2.9.0) el 2026-12-28, **apagado en el servidor** · sigue al plan 34, opción 0

YouTube bloquea las conexiones por las que salen todas las descargas. En la app de Android,
cada móvil presta la suya para sus propias descargas: **móvil → VPS → casa**. El navegador no
puede hacerlo y sigue con VPS → casa.

## Cómo va

1. Al descargar, la app pide una ficha y abre un enlace cifrado con el servidor.
2. yt-dlp sigue en el servidor, pero su conexión con YouTube pasa por ese enlace.
3. El enlace se cierra solo 45 segundos después de la última descarga. Si falla, se usa la
   salida de siempre.

En Ajustes → Descargas se elige: solo con Wi-Fi (de fábrica), también con datos, o nunca.

## Seguridad

- **El móvil no abre ningún puerto:** llama él al servidor, y solo contesta a lo que se le pide.
- **La ficha** sirve una vez y caduca al minuto. Cada enlace tiene su propia clave, así que una
  descarga solo sale por el móvil que la pidió.
- **Solo pasa YouTube**, por HTTPS; lo comprueban el servidor y la app por separado.
- **El móvil no puede leer ni cambiar lo que pasa:** va cifrado entre yt-dlp y YouTube.
- Hay topes de enlaces, de conexiones y de memoria.

## Lo que hay que saber

- **Unos 12 MB por canción** en lugar de 4: el audio baja de YouTube al móvil, sube al servidor y
  vuelve ya convertido.
- **YouTube ve la conexión del usuario** y podría limitarla si descarga mucho.
- **Con la app en segundo plano** Android puede cortar el enlace; entonces se usa la salida de siempre.

## Para desplegarlo (con permiso expreso)

1. ~~Reconstruir la imagen de la app~~: hecho con la 2.9.0 (`music-app:1.0.7`).
2. Darle `SALIDA_MOVIL_PUERTO` (por ejemplo, 5001). Sin esa variable, la función no existe.
3. En el nginx del contenedor web, una `location = /api/salida/enlace` hacia ese puerto con las
   cabeceras `Upgrade` y `Connection "upgrade"`. El puerto no se publica fuera de la red interna.
4. Comprobar que Cloudflare deja pasar WebSocket en ese dominio.
5. ~~Publicar la APK~~: hecho. La 2.8.0 no lleva el enlace y sigue como hasta ahora; en la 2.9.0 el
   ajuste aparece solo al encenderlo (`GET /api/salida`).

En producción manda el `websockets` que trae yt-dlp (17.4 el 2026-12-28), no el de
`requirements.txt`: las pruebas pasan con los dos.

**Marcha atrás:** quitar la variable y reiniciar la app.

## Comprobado

En un emulador con Android 14 y la app completa: una ficha inventada se rechaza, por el enlace
llegan intactas ocho imágenes de YouTube a la vez, y otras webs o direcciones sin cifrar no pasan.
Con un móvil por USB, un prototipo bajó 10 de 10 canciones. **Falta** una descarga entera con esta
versión en un móvil real.

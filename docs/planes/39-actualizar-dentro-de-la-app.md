# 39 · Actualizar la app sin pasar por la web

**Origen:** petición del usuario (2026-12-27) · **Prioridad:** 🟠 Alto
**Estado:** hecho en local, **sin publicar** · se nota a partir de la versión siguiente a la que lo lleve

Antes, «Descargar» abría la página de descarga en el navegador, que volvía a preguntar y
dejaba la APK en Descargas. Ahora la app la baja en la misma ventana del aviso, con una barra,
y abre la de instalar de Android. Vale también para el botón de Ajustes.

## Cómo va

1. `ActualizarPlugin.java` baja `ytmusic.apk` a la caché privada. Cancelar, cerrar la ventana
   o el «atrás» paran la descarga.
2. La primera vez abre el ajuste «Instalar aplicaciones desconocidas» de Android y, al volver
   con el permiso dado, sigue solo.
3. Android pregunta si se quiere actualizar. La música, las listas y los ajustes se quedan.
4. Al arrancar ya actualizada, borra el instalador guardado.

Si falla la conexión se puede reintentar, y siempre queda la página de descarga.

## Seguridad

- **La dirección va escrita en el plugin**, no la pone la página. Solo las compilaciones de
  prueba aceptan otra.
- **Antes de abrir la instalación se comprueba** que lo bajado es esta misma app, más nueva
  que la instalada y con su misma firma. Android vuelve a comprobar la firma al instalar.
- El permiso nuevo es `REQUEST_INSTALL_PACKAGES`, y sin el visto bueno del usuario no instala nada.

## Lo que hay que saber

- **Cloudflare guarda la APK 4 horas.** Por eso se pide con `?v=<versionCode>`: sin eso, recién
  publicada una versión podría llegar la anterior.
- **Google Play Protect** puede enseñar una ventana más, para analizar la app. Es de Google y
  no se puede quitar desde aquí.
- **Android 6 y anteriores** no lo admiten: van a la página de descarga.

## Comprobado

En un emulador con Android 14, de la versión 27 a la 28 desde dentro de la app. Rechazadas:
otra firma, la misma versión, una descarga cortada y un error de la web. **Falta un móvil
real**, que solo se podrá ver con dos versiones publicadas seguidas o con dos de prueba.

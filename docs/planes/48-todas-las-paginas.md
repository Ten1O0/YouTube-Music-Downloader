# 48 · Todas las páginas, con el logo y el diseño nuevos

**Origen:** petición del usuario (2026-12-29) · **Prioridad:** 🟡 Media
**Estado:** hecho en local · pendiente de aprobar y publicar

El plan 46 cambió la app; quedaban las páginas que se abren fuera de ella.

| Página | Cómo estaba | Ahora |
|---|---|---|
| `/download` | Un dibujo inventado y sin mencionar el DJ, el coche ni el año | Portada amarilla con dos pantallas reales y tres tarjetas más, en seis idiomas |
| `/privacidad` | Texto sobre fondo oscuro, sin cabecera propia | Cabecera amarilla con título y fecha. El texto legal no cambia |
| Entrar con Google desde la app | Fondo negro y colores de otra época | Amarilla, con el logo en tinta |
| Sesión iniciada · no se pudo iniciar · app antigua | Igual | Igual que la de entrar, con un botón para volver |
| Errores al iniciar sesión | Una línea de texto suelta | La misma página de error, con el mismo código de respuesta |
| Menús de opciones de la app | Iconos en amarillo | En gris, como en Ajustes |

De paso: `/download` publicaba la huella de la clave anterior a la 2.0. Ahora lleva la de la APK, y una prueba
comprueba que es la misma que la del README.

Las pantallas de la página de descarga se rehacen con `node scripts/capturas-readme.mjs` (escena `web`).

Fuera de este plan: una dirección que no existe responde con datos en bruto, sin página propia, y las páginas de
inicio de sesión están solo en castellano.

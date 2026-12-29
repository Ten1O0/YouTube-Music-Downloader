# 45 · El README, al día

**Origen:** petición del usuario (2026-12-29) · **Prioridad:** 🟢 Bajo
**Estado:** propuesta hecha · pendiente de aprobar

El README enseñaba capturas de octubre y no tenía ninguna del DJ, del coche, de importar ni del resumen del año.

## La idea

- Arriba, qué es y una tabla con todo lo que hace. Cada fila lleva a su sección.
- Debajo, una sección por función: un párrafo, su foto y lo que no se ve en ella.
- Lo técnico largo sale del README: `docs/development.md` y `docs/self-hosting.md`.

## Las capturas

`node scripts/capturas-readme.mjs` las hace todas en menos de dos minutos, con música y portadas inventadas
(`scripts/capturas-readme/ejemplo.mjs`) y la fecha fijada. `montajes.mjs` dice cuáles van juntas y con qué
marco; salen en WebP con el fondo transparente, para el tema claro y el oscuro de GitHub.

Con nombres de escena (`movil`, `dj`, `importar`, `anio`, `coche`, `escritorio`) solo rehace esas; con
`--montar`, solo los montajes.

El nombre y el logo cambiaron el mismo día (plan 46): las capturas y la cabecera ya llevan los nuevos.

# 43 · Invitar a «Tu año en la música»: una ventana y una franja en Inicio

**Origen:** petición del usuario (2026-12-28) · **Prioridad:** 🟢 Bajo
**Estado:** hecho · desplegado (2.9.1) el 2026-12-28, probado antes en el móvil del usuario · sigue a los planes 17 y 35

El resumen del año cambió entero en el plan 35, pero solo se llegaba desde Ajustes → Tus datos. Ahora
se enseña hasta el 6 de enero.

## Qué hay

- **La ventana del estreno.** Sale una vez, al abrir la app con Inicio delante y sin nada encima.
  «Nuevo diseño» en grande, el disco girando y «Ver mi disco». Se cierra con la X, tocando fuera, con
  Escape o con «atrás». Solo en 2026: el año que viene ya no será nuevo.
- **La franja.** A todo el ancho, entre los accesos y el DJ, del 1 de diciembre al 6 de enero de cada
  año. Sustituye a la tarjeta del plan 17, que se retiraba el 23 de diciembre.

Las dos enseñan el disco de verdad de quien las abre, con el amarillo y la letra de la primera
pantalla del resumen.

## Decisiones

- **Solo se invita a quien tiene algo que ver:** 60 minutos y 20 escuchas, el mínimo del plan 17. Con
  menos, el resumen es una pantalla de «todavía no».
- **Hasta el 6 de enero se habla del año que acaba**, también en «Tus datos». El nuevo no tiene nada
  que contar.
- **En la pantalla del coche no sale ninguna de las dos.**
- El código se carga aparte y solo en esas fechas (`features/wrapped/invitacion.js`). La franja guarda
  su sitio desde el segundo arranque, para que el DJ no se mueva bajo el dedo.
- La ventana de «hay una versión nueva» espera a que se cierre el resumen.

Pruebas: recorridos 218, 219 y 220, y `test_resumen_entrada.mjs`.

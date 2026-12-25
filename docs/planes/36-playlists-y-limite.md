# 36 · Playlists para ti, un Inicio con más vida y un límite a la nube

> **Estado:** hecho y desplegado en la 2.7.0 (25-12-2026).
> **Origen:** petición del usuario tras probar la versión local.

## 1. Playlists para ti

Playlists que ya existen en YouTube, en el Inicio, elegidas por los artistas que más
suenan en los dos últimos meses.

- **Cuántas:** hasta ocho, dos por búsqueda. Unas son de un artista tuyo y otras lo
  juntan con los que se le parecen.
- **Pocas consultas** (plan 34): cuatro búsquedas al día por dispositivo como mucho, y la
  nube guarda cada una 24 horas para todos. `GET /api/listas-para-ti`, con tope de 12 por
  minuto.
- **Abrir una** no añade nada: se ve y se escucha en la pantalla de las listas.
- **«Añadir a tus playlists»** la guarda sin descargarla. Se queda como está ese día;
  con «Mantenerla al día con YouTube» entran solas las canciones nuevas.
- **Fuera** los canales y las mezclas, que YouTube mezcla con las listas, y los vídeos
  borrados o privados.

Código: `ListasParaTi` en `backend/dj.py`, `inicio/listas-yt-modelo.js` y `listas-yt.js`.

## 2. El Inicio, sin repetir estructura

| Sección | Forma |
|---|---|
| Accesos | Favoritos en grande y el resto en pequeño |
| Lo último que has puesto | Una portada grande y las demás en columnas de tres, de lado |
| Playlists para ti | Carteles anchos, de lado |
| Para descubrir | Filas, hacia abajo |
| Tus playlists | Un muro a dos alturas, hacia abajo |
| Hace tiempo que no las pones | Discos que pasan solos; se paran al tocarlos |

En el coche no se mueve nada solo, ni con «reducir movimiento».

## 3. Límite de canciones desde la nube

**15 al día sin cuenta y 30 con ella** (`AL_DIA` en `nube/limite.js`).

- **Por qué esas:** en los 60 días medidos, quien tiene cuenta puso de 3 a 10 canciones al
  día. Con 30 casi nadie lo notará; con 15 hay para probar la app y un motivo para entrar.
- **Cuenta** cada canción distinta que suena sin estar descargada: en una lista, con el DJ
  o con la radio. Repetirla no cuenta y descargarla devuelve su hueco.
- **Al llegar:** se avisa cuando quedan 5. Después, las listas saltan a la siguiente
  descargada y el DJ sigue solo con lo tuyo. Lo descargado suena siempre.
- **Dónde se ve:** en Ajustes → Descargas.

**Lo que no hace:**

- Una canción escuchada le cuesta a YouTube lo mismo que una descargada. El límite reduce
  lo que se escucha sin querer guardarlo, pero no evita por sí solo otro bloqueo.
- El recuento es de cada dispositivo: borrar los datos lo pone a cero. Contra el abuso está
  el tope por hora de la nube.

## 4. La nube en la biblioteca del móvil

En pantallas estrechas, «Desde la nube» es solo un icono y el artista se lee entero. El
nombre sigue ahí para los lectores de pantalla.

## Pruebas

`test_dj.py`, `test_limite_nube.mjs` y los recorridos 183, 190 y 191.

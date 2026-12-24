"""
Resume lo que se le ha pedido al DJ y saca lo que conviene mirar (plan 32).

    python3 scripts/dj/revisar.py peticiones-2026-12.txt [más ficheros]

En el servidor están en DATA_DIR/dj/. Lo que aquí salga mal entendido se añade a
peticiones.json con lo que debería salir, y se vuelve a medir con medir.mjs.
"""

import collections
import pathlib
import sys

FALLA = {'nada', 'pocas', 'no_musical'}

filas = []
for ruta in sys.argv[1:]:
    for linea in pathlib.Path(ruta).read_text('utf-8').splitlines():
        partes = linea.split(' | ', 5)
        if len(partes) == 6 and not linea.startswith('#'):
            filas.append(partes)
if not filas:
    sys.exit('No hay peticiones que revisar.')

print(f'{len(filas)} peticiones')
for i, nombre in ((1, 'origen'), (2, 'la entendió'), (3, 'resultado'), (4, 'después')):
    cuenta = collections.Counter(f[i] for f in filas).most_common()
    print(f'  {nombre}: ' + ', '.join(f'{v} {n} ({100 * n // len(filas)} %)' for v, n in cuenta))

dudosas = collections.Counter((f[2], f[3], f[4], f[5]) for f in filas if f[3] in FALLA or f[4] != 'siguio')
print(f'\nPara mirar: {sum(dudosas.values())} (no se pudo poner, o se pidió otra cosa enseguida)')
for (via, resultado, despues, que), n in dudosas.most_common():
    print(f'  {n}× [{via}, {resultado}, {despues}] {que}')

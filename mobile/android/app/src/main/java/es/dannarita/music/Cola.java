package es.dannarita.music;

import java.util.ArrayList;
import java.util.List;

/** Qué suena y qué va después, con la canción y el segundo por donde empezar. */
final class Cola {
    final List<Cancion> canciones;
    final int indice;
    final long posicionMs;
    /** 0 no repite, 1 repite la cola, 2 repite la canción: como en la app. */
    final int repetir;

    Cola(List<Cancion> canciones, int indice, long posicionMs, int repetir) {
        this.canciones = new ArrayList<>(canciones);
        this.indice = Math.max(0, Math.min(indice, Math.max(0, canciones.size() - 1)));
        this.posicionMs = Math.max(0, posicionMs);
        this.repetir = repetir;
    }

    boolean vacia() { return canciones.isEmpty(); }

    Cancion actual() { return vacia() ? null : canciones.get(indice); }
}

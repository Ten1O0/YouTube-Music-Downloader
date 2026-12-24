package es.dannarita.music;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.AtomicFile;
import android.util.Log;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Lo último que sonaba, en disco: es lo que pone el coche al darle a
 * reproducir con la app cerrada. La cola la escribe quien reproduce (la web o
 * el reproductor de respaldo); la posición va aparte porque cambia más.
 */
final class ColaGuardada {
    private static final String FICHERO = "cola_coche_v1.json";
    private static final String PREFS = "coche";

    private final File fichero;
    private final SharedPreferences prefs;

    ColaGuardada(Context c) {
        fichero = new File(c.getFilesDir(), FICHERO);
        prefs = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** El ajuste «Seguir después de otro audio», también para el reproductor de respaldo. */
    boolean reanudar() { return prefs.getBoolean("reanudar", true); }

    synchronized void guardar(JSONObject cola) {
        if (cola.has("reanudar")) prefs.edit().putBoolean("reanudar", cola.optBoolean("reanudar", true)).apply();
        AtomicFile f = new AtomicFile(fichero);
        FileOutputStream salida = null;
        try {
            salida = f.startWrite();
            salida.write(cola.toString().getBytes(StandardCharsets.UTF_8));
            f.finishWrite(salida);
        } catch (IOException e) {
            f.failWrite(salida);
            Log.w("ColaGuardada", "No se pudo guardar: " + e);
        }
    }

    void guardar(Cola cola) {
        try {
            JSONArray lista = new JSONArray();
            for (Cancion c : cola.canciones) lista.put(c.aJson().put("ganancia", c.ganancia));
            guardar(new JSONObject().put("canciones", lista).put("indice", cola.indice).put("repetir", cola.repetir));
        } catch (JSONException e) {
            Log.w("ColaGuardada", "No se pudo guardar: " + e);
        }
    }

    void guardarPosicion(String src, long ms) {
        prefs.edit().putString("src", src).putLong("ms", ms).apply();
    }

    /** La cola guardada, solo con lo que sigue en el móvil. Null si no queda nada. */
    synchronized Cola leer(Context contexto) {
        if (!fichero.exists()) return null;
        try {
            JSONObject o = new JSONObject(new String(new AtomicFile(fichero).readFully(), StandardCharsets.UTF_8));
            JSONArray lista = o.getJSONArray("canciones");
            int indice = o.optInt("indice");
            List<Cancion> canciones = new ArrayList<>();
            int donde = 0;
            for (int i = 0; i < lista.length(); i++) {
                Cancion c = Cancion.de(lista.optJSONObject(i));
                // La actual, si no se puede, deja el sitio a la siguiente que sí
                if (i == indice) donde = canciones.size();
                if (c != null && c.ficheroAudio(contexto).exists()) canciones.add(c);
            }
            if (canciones.isEmpty()) return null;
            Cola cola = new Cola(canciones, donde, 0, o.optInt("repetir"));
            boolean misma = cola.actual().src.equals(prefs.getString("src", ""));
            return misma ? new Cola(canciones, donde, prefs.getLong("ms", 0), cola.repetir) : cola;
        } catch (IOException | JSONException e) {
            Log.w("ColaGuardada", "No se pudo leer: " + e);
            return null;
        }
    }
}

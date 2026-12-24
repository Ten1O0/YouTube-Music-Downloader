package es.dannarita.music;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * El lado de la web de la sesión multimedia (native/media-session.js): le
 * cuenta al servicio lo que suena y recibe los botones del sistema, de los
 * auriculares y del coche. Sustituye a @jofr/capacitor-media-session.
 */
@CapacitorPlugin(name = "MediaSession")
public class SesionPlugin extends Plugin {
    private static final int ESPERA_RED_MS = 8000;

    private final Handler principal = new Handler(Looper.getMainLooper());
    private final Map<String, PluginCall> oyentes = new ConcurrentHashMap<>();

    // ── De la web al servicio ──

    @PluginMethod
    public void setMetadata(PluginCall call) {
        String titulo = call.getString("title", "");
        String artista = call.getString("artist", "");
        String album = call.getString("album", "");
        Bitmap imagen = null;
        JSArray artwork = call.getArray("artwork");
        for (int i = 0; artwork != null && i < artwork.length() && imagen == null; i++) {
            JSONObject una = artwork.optJSONObject(i);
            if (una != null) imagen = imagen(una.optString("src"));
        }
        Bitmap caratula = imagen;
        Uri direccion = CaratulasProvider.guardarActual(getContext(), caratula);
        principal.post(() -> {
            MusicaService.Web w = MusicaService.WEB;
            w.titulo = titulo;
            w.artista = artista;
            w.album = album;
            w.caratula = caratula;
            w.direccion = direccion;
            w.conCancion = true;
            refrescar();
            call.resolve();
        });
    }

    @PluginMethod
    public void setPlaybackState(PluginCall call) {
        String estado = call.getString("playbackState", "none");
        // Pausada por el sistema y no por el usuario: hay que esperar a que acabe lo otro
        boolean esperar = Boolean.TRUE.equals(call.getBoolean("esperar", false));
        principal.post(() -> {
            MusicaService.WEB.sonando = "playing".equals(estado);
            MusicaService.WEB.anclar();
            MusicaService s = MusicaService.instancia();
            if (s != null) s.alCambiarWeb(esperar);
            else if (MusicaService.WEB.sonando) MusicaService.arrancar(getContext());
            call.resolve();
        });
    }

    @PluginMethod
    public void setPositionState(PluginCall call) {
        double duracion = call.getDouble("duration", 0.0);
        double posicion = call.getDouble("position", 0.0);
        float velocidad = call.getFloat("playbackRate", 1f);
        principal.post(() -> {
            MusicaService.WEB.duracionMs = Math.round(duracion * 1000);
            MusicaService.WEB.velocidad = velocidad == 0 ? 1 : velocidad;
            MusicaService.WEB.situar(Math.round(posicion * 1000));
            refrescar();
            call.resolve();
        });
    }

    /** La cola, para seguir con ella si la app se cierra (features/player/coche.js). */
    @PluginMethod
    public void guardarCola(PluginCall call) {
        // Los métodos de los plugins no corren en el hilo principal: se puede escribir aquí
        new ColaGuardada(getContext()).guardar(call.getData());
        String src = call.getString("src", "");
        principal.post(() -> { MusicaService.WEB.src = src; });
        call.resolve();
    }

    /**
     * Al abrir la app: si el reproductor de respaldo tiene algo, se para y la
     * web sigue por el mismo sitio. Sin nada, responde vacío.
     */
    @PluginMethod
    public void tomarRelevo(PluginCall call) {
        principal.post(() -> {
            MusicaService s = MusicaService.instancia();
            JSObject r = new JSObject();
            try {
                if (s != null) s.darRelevo(r);
            } catch (JSONException e) {
                call.reject(e.toString());
                return;
            }
            call.resolve(r);
        });
    }

    @PluginMethod(returnType = PluginMethod.RETURN_CALLBACK)
    public void setActionHandler(PluginCall call) {
        call.setKeepAlive(true);
        String accion = call.getString("action");
        if (accion != null) oyentes.put(accion, call);
    }

    // ── Del servicio a la web ──

    @Override
    public void load() {
        principal.post(() -> { MusicaService.WEB.plugin = this; });
    }

    /** Si la web ya escucha esta acción. Recién abierta la app, todavía no. */
    boolean escucha(String accion) { return oyentes.containsKey(accion); }

    void enviar(String accion, JSObject datos) {
        PluginCall call = oyentes.get(accion);
        if (call == null) return;
        datos.put("action", accion);
        call.resolve(datos);
    }

    @Override
    protected void handleOnDestroy() {
        // Deslizada fuera de Recientes: se para, como siempre. Si la cierra el
        // sistema por falta de memoria, la música sigue con el de respaldo
        boolean laCierraElUsuario = getActivity() == null || getActivity().isFinishing();
        oyentes.clear();
        if (MusicaService.WEB.plugin != this) return;
        MusicaService s = MusicaService.instancia();
        if (s != null) s.alCerrarWeb(laCierraElUsuario);
        MusicaService.WEB.vaciar();
    }

    private void refrescar() {
        MusicaService s = MusicaService.instancia();
        if (s != null) s.refrescar();
    }

    private static Bitmap imagen(String src) {
        try {
            int base64 = src.indexOf(";base64,");
            if (base64 != -1) {
                byte[] datos = Base64.decode(src.substring(base64 + 8), Base64.DEFAULT);
                return BitmapFactory.decodeByteArray(datos, 0, datos.length);
            }
            if (!src.startsWith("https://") && !src.startsWith("http://")) return null;
            HttpURLConnection c = (HttpURLConnection) new URL(src).openConnection();
            c.setConnectTimeout(ESPERA_RED_MS);
            c.setReadTimeout(ESPERA_RED_MS);
            try (InputStream in = c.getInputStream()) {
                return BitmapFactory.decodeStream(in);
            } finally {
                c.disconnect();
            }
        } catch (IOException | IllegalArgumentException e) {
            return null; // sin carátula, pero con título y botones
        }
    }
}

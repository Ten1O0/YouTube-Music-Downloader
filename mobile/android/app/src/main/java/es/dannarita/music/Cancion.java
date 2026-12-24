package es.dannarita.music;

import android.content.Context;
import android.net.Uri;
import android.os.Environment;
import java.io.File;
import org.json.JSONException;
import org.json.JSONObject;

/** Una canción descargada, tal y como la necesita el coche: qué es y dónde está su audio. */
final class Cancion {
    private static final double OBJETIVO_LUFS = -16;

    final String src;
    final String titulo;
    final String artista;
    final String audio;
    final String miniatura;
    final String caratula;
    final long duracionMs;
    /** Igualar volumen (core/loudness.js): nunca mayor que 1. */
    final float ganancia;

    private Cancion(String src, String titulo, String artista, String audio, String miniatura, String caratula, long duracionMs, float ganancia) {
        this.src = src;
        this.titulo = titulo;
        this.artista = artista;
        this.audio = audio;
        this.miniatura = miniatura;
        this.caratula = caratula;
        this.duracionMs = duracionMs;
        this.ganancia = ganancia;
    }

    /** Desde la biblioteca, las listas o la cola que guarda la web. Null si no tiene audio en el móvil. */
    static Cancion de(JSONObject o) {
        if (o == null) return null;
        String src = texto(o, "src");
        String audio = texto(o, "localPath");
        if (src.isEmpty() || audio.isEmpty()) return null;
        // Los mismos nombres que enseña la app (nombreDe, core/titles.js)
        String titulo = primero(texto(o, "track"), texto(o, "title"), "—");
        String artista = primero(texto(o, "artist"), texto(o, "channel"), "");
        // Con una portada generada elegida en «Editar», la del fichero ya no es la suya
        boolean conPortada = !texto(o, "portada").isEmpty();
        String miniatura = conPortada ? "" : texto(o, "localThumbnailPath");
        String caratula = conPortada ? "" : primero(texto(o, "localCaratulaPath"), miniatura, "");
        return new Cancion(src, titulo, artista, audio, miniatura, caratula,
            Math.round(o.optDouble("duration", 0) * 1000), ganancia(o));
    }

    private static float ganancia(JSONObject o) {
        if (o.has("ganancia")) return (float) Math.max(0, Math.min(1, o.optDouble("ganancia", 1)));
        JSONObject medida = o.optJSONObject("loudness");
        double lufs = medida == null ? Double.NaN : medida.optDouble("lufs", Double.NaN);
        if (Double.isNaN(lufs)) return 1;
        return (float) Math.min(1, Math.pow(10, (OBJETIVO_LUFS - lufs) / 20));
    }

    /** Lo justo para que la web la reproduzca aunque ya no esté en su biblioteca. */
    JSONObject aJson() throws JSONException {
        JSONObject o = new JSONObject();
        o.put("src", src);
        o.put("title", titulo);
        o.put("channel", artista);
        o.put("localPath", audio);
        if (!miniatura.isEmpty()) o.put("localThumbnailPath", miniatura);
        if (!caratula.isEmpty()) o.put("localCaratulaPath", caratula);
        if (duracionMs > 0) o.put("duration", duracionMs / 1000);
        return o;
    }

    File ficheroAudio(Context c) {
        // Lo importado y la caché de la radio, en DATA; las descargas, en Documentos (core/audio-store.js)
        boolean enDatos = audio.startsWith("imported_") || audio.startsWith("radio/");
        return new File(enDatos ? c.getFilesDir() : documentos(), audio);
    }

    File ficheroCaratula(Context c) {
        return caratula.isEmpty() ? null : ficheroImagen(c, caratula);
    }

    /** La miniatura para las listas del coche, que solo admiten direcciones content://. */
    Uri uriMiniatura() {
        String ruta = miniatura.isEmpty() ? caratula : miniatura;
        return ruta.isEmpty() ? null : CaratulasProvider.uri(ruta, enDatos(ruta));
    }

    /** La grande, para la pantalla de lo que suena. */
    Uri uriCaratula() { return caratula.isEmpty() ? null : CaratulasProvider.uri(caratula, enDatos(caratula)); }

    private File ficheroImagen(Context c, String ruta) {
        return new File(enDatos(ruta) ? c.getFilesDir() : documentos(), ruta);
    }

    private boolean enDatos(String ruta) {
        return ruta.startsWith("miniaturas/") || audio.startsWith("imported_");
    }

    static File documentos() {
        return Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS);
    }

    /** optString devuelve "null" para un null de JSON. */
    static String texto(JSONObject o, String clave) {
        return o.isNull(clave) ? "" : o.optString(clave, "").trim();
    }

    private static String primero(String a, String b, String siNo) {
        if (!a.isEmpty()) return a;
        return b.isEmpty() ? siNo : b;
    }
}

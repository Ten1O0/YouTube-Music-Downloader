package es.dannarita.music;

import android.content.Context;
import android.net.Uri;
import android.os.Bundle;
import android.support.v4.media.MediaBrowserCompat.MediaItem;
import android.support.v4.media.MediaDescriptionCompat;
import android.util.Log;
import androidx.media.utils.MediaConstants;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * La biblioteca que se ve en la pantalla del coche: listas, canciones, artistas
 * y favoritas. Sale de las copias que la web ya guarda en la carpeta de la app,
 * así que funciona aunque la app esté cerrada. Solo lo descargado: en la
 * carretera no se puede contar con la red.
 */
final class Catalogo {
    static final String RAIZ = "raiz";
    static final String RECIENTE = "reciente";
    static final String VACIA = "vacia";
    private static final String LISTAS = "listas";
    private static final String CANCIONES = "canciones";
    private static final String ARTISTAS = "artistas";
    private static final String FAVORITAS = "favoritas";
    static final String[] PESTANAS = { LISTAS, CANCIONES, ARTISTAS, FAVORITAS };

    private static final String LISTA = "lista:";
    private static final String ARTISTA = "artista:";
    private static final String PONER = "poner";
    private static final String ALEATORIO = "aleatorio";

    static final String FICHERO_BIBLIOTECA = "library_backup_v1.json";
    static final String FICHERO_LISTAS = "playlists_backup_v1.json";
    static final String FICHERO_FAVORITOS = "favoritos_backup_v1.json";
    private static final String TAG = "Catalogo";

    private static final class Lista {
        final String id;
        final String nombre;
        final List<Cancion> canciones;
        Lista(String id, String nombre, List<Cancion> canciones) { this.id = id; this.nombre = nombre; this.canciones = canciones; }
    }

    private final Context contexto;
    private String version = "";
    private List<Cancion> canciones = new ArrayList<>();
    private List<Cancion> favoritas = new ArrayList<>();
    private List<Lista> listas = new ArrayList<>();
    private Map<String, List<Cancion>> artistas = new LinkedHashMap<>();

    Catalogo(Context contexto) { this.contexto = contexto; }

    static boolean esSuyo(String fichero) {
        return FICHERO_BIBLIOTECA.equals(fichero) || FICHERO_LISTAS.equals(fichero) || FICHERO_FAVORITOS.equals(fichero);
    }

    // ── Lectura ──

    private synchronized void leer() {
        StringBuilder v = new StringBuilder();
        for (String n : new String[] { FICHERO_BIBLIOTECA, FICHERO_LISTAS, FICHERO_FAVORITOS }) {
            File f = new File(contexto.getFilesDir(), n);
            v.append(f.lastModified()).append('/').append(f.length()).append(' ');
        }
        if (v.toString().equals(version)) return;
        try {
            JSONArray biblioteca = leerLista(contexto, FICHERO_BIBLIOTECA);
            JSONArray guardadas = leerLista(contexto, FICHERO_LISTAS);
            JSONArray ids = leerLista(contexto, FICHERO_FAVORITOS);

            List<Cancion> todas = new ArrayList<>();
            Map<String, Cancion> porId = new HashMap<>();
            Map<String, Cancion> porSrc = new HashMap<>();
            for (int i = 0; i < biblioteca.length(); i++) {
                JSONObject o = biblioteca.optJSONObject(i);
                Cancion c = enElMovil(Cancion.de(o));
                if (c == null) continue;
                todas.add(c);
                porSrc.put(c.src, c);
                String id = Cancion.texto(o, "videoId");
                if (!id.isEmpty()) porId.put(id, c);
            }

            List<Lista> conMusica = new ArrayList<>();
            for (int i = 0; i < guardadas.length(); i++) {
                JSONObject o = guardadas.optJSONObject(i);
                JSONArray suyas = o == null ? null : o.optJSONArray("songs");
                if (suyas == null) continue;
                List<Cancion> dentro = new ArrayList<>();
                for (int k = 0; k < suyas.length(); k++) {
                    JSONObject s = suyas.optJSONObject(k);
                    if (s == null) continue;
                    // La de la biblioteca manda: la copia de la lista puede ser de antes de descargarla
                    Cancion c = porId.get(Cancion.texto(s, "videoId"));
                    if (c == null) c = porSrc.get(Cancion.texto(s, "src"));
                    if (c == null) c = enElMovil(Cancion.de(s));
                    if (c != null) dentro.add(c);
                }
                if (!dentro.isEmpty()) conMusica.add(new Lista(Cancion.texto(o, "id"), Cancion.texto(o, "name"), dentro));
            }

            List<Cancion> marcadas = new ArrayList<>();
            for (int i = 0; i < ids.length(); i++) {
                Cancion c = porId.get(ids.optString(i));
                if (c != null) marcadas.add(c);
            }

            Map<String, List<Cancion>> ordenados = new TreeMap<>();
            for (Cancion c : todas) {
                if (c.artista.isEmpty()) continue;
                String clave = simple(c.artista);
                if (!ordenados.containsKey(clave)) ordenados.put(clave, new ArrayList<>());
                ordenados.get(clave).add(c);
            }

            canciones = todas;
            listas = conMusica;
            favoritas = marcadas;
            artistas = ordenados;
            version = v.toString();
        } catch (IOException | JSONException e) {
            // A medio escribir: se sigue con lo de antes y se relee en la próxima
            Log.w(TAG, "No se pudo leer la biblioteca: " + e);
        }
    }

    private Cancion enElMovil(Cancion c) {
        return c != null && c.ficheroAudio(contexto).exists() ? c : null;
    }

    static String leerTexto(File f) throws IOException {
        try (FileInputStream in = new FileInputStream(f)) {
            byte[] datos = new byte[(int) f.length()];
            int leidos = 0;
            while (leidos < datos.length) {
                int n = in.read(datos, leidos, datos.length - leidos);
                if (n < 0) break;
                leidos += n;
            }
            return new String(datos, 0, leidos, StandardCharsets.UTF_8);
        }
    }

    private static JSONArray leerLista(Context c, String nombre) throws IOException, JSONException {
        File f = new File(c.getFilesDir(), nombre);
        return f.exists() ? new JSONArray(leerTexto(f)) : new JSONArray();
    }

    // ── Lo que se ve ──

    synchronized List<MediaItem> hijos(String id) {
        leer();
        List<MediaItem> salida = new ArrayList<>();
        switch (id) {
            case RAIZ:
                if (!listas.isEmpty()) salida.add(pestana(LISTAS, R.string.coche_listas, R.drawable.ic_coche_listas, true));
                salida.add(pestana(CANCIONES, R.string.coche_canciones, R.drawable.ic_coche_canciones, false));
                if (!artistas.isEmpty()) salida.add(pestana(ARTISTAS, R.string.coche_artistas, R.drawable.ic_coche_artistas, false));
                if (!favoritas.isEmpty()) salida.add(pestana(FAVORITAS, R.string.coche_favoritas, R.drawable.ic_coche_favoritas, false));
                return salida;
            case VACIA:
                return salida;
            case LISTAS:
                for (Lista l : listas) salida.add(carpeta(LISTA + l.id, l.nombre, l.canciones));
                return salida;
            case ARTISTAS:
                for (Map.Entry<String, List<Cancion>> a : artistas.entrySet()) {
                    salida.add(carpeta(ARTISTA + a.getKey(), a.getValue().get(0).artista, a.getValue()));
                }
                return salida;
            default:
                List<Cancion> dentro = de(id);
                if (dentro.size() > 1) salida.add(aleatorio(id));
                for (Cancion c : dentro) salida.add(cancion(id, c));
                return salida;
        }
    }

    private List<Cancion> de(String id) {
        if (CANCIONES.equals(id)) return canciones;
        if (FAVORITAS.equals(id)) return favoritas;
        if (id.startsWith(LISTA)) {
            for (Lista l : listas) if ((LISTA + l.id).equals(id)) return l.canciones;
        }
        if (id.startsWith(ARTISTA)) {
            List<Cancion> suyas = artistas.get(id.substring(ARTISTA.length()));
            if (suyas != null) return suyas;
        }
        return Collections.emptyList();
    }

    private Uri icono(int recurso) {
        return Uri.parse("android.resource://" + contexto.getPackageName() + "/drawable/" + contexto.getResources().getResourceEntryName(recurso));
    }

    private MediaItem pestana(String id, int nombre, int icono, boolean enCuadricula) {
        Bundle estilo = new Bundle();
        estilo.putInt(MediaConstants.DESCRIPTION_EXTRAS_KEY_CONTENT_STYLE_BROWSABLE, enCuadricula
            ? MediaConstants.DESCRIPTION_EXTRAS_VALUE_CONTENT_STYLE_GRID_ITEM
            : MediaConstants.DESCRIPTION_EXTRAS_VALUE_CONTENT_STYLE_LIST_ITEM);
        return new MediaItem(new MediaDescriptionCompat.Builder().setMediaId(id).setTitle(contexto.getString(nombre))
            .setIconUri(icono(icono)).setExtras(estilo).build(), MediaItem.FLAG_BROWSABLE);
    }

    private MediaItem carpeta(String id, String nombre, List<Cancion> dentro) {
        Uri imagen = null;
        for (Cancion c : dentro) {
            imagen = c.uriMiniatura();
            if (imagen != null) break;
        }
        String cuantas = contexto.getResources().getQuantityString(R.plurals.coche_n_canciones, dentro.size(), dentro.size());
        return new MediaItem(new MediaDescriptionCompat.Builder().setMediaId(id).setTitle(nombre).setSubtitle(cuantas)
            .setIconUri(imagen).build(), MediaItem.FLAG_BROWSABLE);
    }

    private MediaItem aleatorio(String donde) {
        return new MediaItem(new MediaDescriptionCompat.Builder().setMediaId(idDe(ALEATORIO, donde, ""))
            .setTitle(contexto.getString(R.string.coche_aleatorio)).setIconUri(icono(R.drawable.ic_coche_aleatorio)).build(), MediaItem.FLAG_PLAYABLE);
    }

    private MediaItem cancion(String donde, Cancion c) {
        return new MediaItem(new MediaDescriptionCompat.Builder().setMediaId(idDe(PONER, donde, c.src)).setTitle(c.titulo)
            .setSubtitle(c.artista).setIconUri(c.uriMiniatura()).build(), MediaItem.FLAG_PLAYABLE);
    }

    MediaItem reciente(Cancion c) {
        return new MediaItem(new MediaDescriptionCompat.Builder().setMediaId(RECIENTE).setTitle(c.titulo)
            .setSubtitle(c.artista).setIconUri(c.uriMiniatura()).build(), MediaItem.FLAG_PLAYABLE);
    }

    // ── Lo que se elige ──

    private static String idDe(String accion, String donde, String src) {
        return accion + "|" + Uri.encode(donde) + "|" + Uri.encode(src);
    }

    /** La cola de lo que se ha tocado: la canción y todo lo que tenía alrededor. */
    synchronized Cola colaDe(String mediaId) {
        leer();
        String[] partes = mediaId == null ? new String[0] : mediaId.split("\\|", -1);
        if (partes.length != 3) return null;
        List<Cancion> dentro = new ArrayList<>(de(Uri.decode(partes[1])));
        if (dentro.isEmpty()) return null;
        if (ALEATORIO.equals(partes[0])) {
            Collections.shuffle(dentro);
            return new Cola(dentro, 0, 0, 0);
        }
        String src = Uri.decode(partes[2]);
        for (int i = 0; i < dentro.size(); i++) if (dentro.get(i).src.equals(src)) return new Cola(dentro, i, 0, 0);
        return null;
    }

    /** Todo, en aleatorio: para «pon música» sin nada anterior. */
    synchronized Cola cualquiera() {
        leer();
        if (canciones.isEmpty()) return null;
        List<Cancion> mezcla = new ArrayList<>(canciones);
        Collections.shuffle(mezcla);
        return new Cola(mezcla, 0, 0, 0);
    }

    /** Por voz: una lista, un artista o una canción. Null si no hay nada parecido. */
    synchronized Cola buscar(String consulta) {
        leer();
        String q = simple(consulta);
        if (q.isEmpty()) return cualquiera();
        for (Lista l : listas) if (simple(l.nombre).equals(q)) return new Cola(l.canciones, 0, 0, 0);
        for (Map.Entry<String, List<Cancion>> a : artistas.entrySet()) if (a.getKey().equals(q)) return new Cola(a.getValue(), 0, 0, 0);
        List<Cancion> parecidas = parecidas(q);
        if (!parecidas.isEmpty()) return new Cola(parecidas, 0, 0, 0);
        for (Lista l : listas) if (simple(l.nombre).contains(q)) return new Cola(l.canciones, 0, 0, 0);
        return null;
    }

    synchronized List<MediaItem> resultados(String consulta) {
        leer();
        List<MediaItem> salida = new ArrayList<>();
        String q = simple(consulta);
        if (q.isEmpty()) return salida;
        for (Lista l : listas) if (simple(l.nombre).contains(q)) salida.add(carpeta(LISTA + l.id, l.nombre, l.canciones));
        for (Cancion c : parecidas(q)) salida.add(cancion(CANCIONES, c));
        return salida;
    }

    /** Las que tienen todas las palabras en el título o el artista; primero las del título exacto. */
    private List<Cancion> parecidas(String q) {
        List<Cancion> exactas = new ArrayList<>();
        List<Cancion> resto = new ArrayList<>();
        String[] palabras = q.split(" ");
        for (Cancion c : canciones) {
            String titulo = simple(c.titulo);
            String todo = titulo + " " + simple(c.artista);
            boolean encaja = true;
            for (String p : palabras) if (!todo.contains(p)) { encaja = false; break; }
            if (encaja) (titulo.equals(q) ? exactas : resto).add(c);
        }
        exactas.addAll(resto);
        return exactas;
    }

    /** Sin mayúsculas, tildes ni signos: lo que entiende el coche no los trae. */
    static String simple(String s) {
        if (s == null) return "";
        return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}+", "")
            .toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
    }
}

package es.dannarita.music;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.Locale;

/**
 * Las carátulas para la pantalla del coche: Android Auto las pide desde su
 * propia app y solo admite direcciones content://. Solo lectura, y solo
 * imágenes que cuelguen de la carpeta de la app o de Documentos/YTMusic.
 */
public class CaratulasProvider extends ContentProvider {
    private static final String AUTORIDAD = "es.dannarita.music.caratulas";
    private static final String DATOS = "datos";
    private static final String DOCUMENTOS = "documentos";
    private static final String ACTUAL = "sonando";

    static Uri uri(String ruta, boolean enDatos) {
        return new Uri.Builder().scheme("content").authority(AUTORIDAD)
            .appendPath(enDatos ? DATOS : DOCUMENTOS).appendPath(ruta).build();
    }

    /**
     * La carátula de lo que suena en la web, en un fichero: el coche no admite
     * la imagen suelta, y puede ser una portada generada o venir de internet.
     * Con un nombre nuevo cada vez, para que el coche no enseñe la anterior.
     */
    static Uri guardarActual(Context c, Bitmap imagen) {
        if (imagen == null) return null;
        File carpeta = new File(c.getFilesDir(), ACTUAL);
        File[] anteriores = carpeta.listFiles();
        String nombre = System.currentTimeMillis() + ".jpg";
        if (!carpeta.isDirectory() && !carpeta.mkdirs()) return null;
        try (FileOutputStream salida = new FileOutputStream(new File(carpeta, nombre))) {
            imagen.compress(Bitmap.CompressFormat.JPEG, 90, salida);
        } catch (IOException e) {
            return null;
        }
        // La última se deja: el coche puede estar leyéndola
        if (anteriores != null && anteriores.length > 1) {
            Arrays.sort(anteriores);
            for (int i = 0; i < anteriores.length - 1; i++) anteriores[i].delete();
        }
        return uri(ACTUAL + "/" + nombre, true);
    }

    static boolean esImagen(String nombre) {
        String n = nombre.toLowerCase(Locale.ROOT);
        return n.endsWith(".jpg") || n.endsWith(".jpeg") || n.endsWith(".png") || n.endsWith(".webp");
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String modo) throws FileNotFoundException {
        if (!"r".equals(modo) || getContext() == null || uri.getPathSegments().size() != 2) throw new FileNotFoundException();
        String donde = uri.getPathSegments().get(0);
        String ruta = uri.getPathSegments().get(1);
        File base = DATOS.equals(donde) ? getContext().getFilesDir() : new File(Cancion.documentos(), "YTMusic");
        File pedido = DATOS.equals(donde) ? new File(base, ruta) : new File(Cancion.documentos(), ruta);
        try {
            // Con la ruta real: ni «..» ni enlaces que salgan de la carpeta
            File real = pedido.getCanonicalFile();
            if (!real.getPath().startsWith(base.getCanonicalPath() + File.separator) || !esImagen(real.getName())) {
                throw new FileNotFoundException();
            }
            return ParcelFileDescriptor.open(real, ParcelFileDescriptor.MODE_READ_ONLY);
        } catch (IOException e) {
            throw new FileNotFoundException();
        }
    }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return "image/*"; }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}

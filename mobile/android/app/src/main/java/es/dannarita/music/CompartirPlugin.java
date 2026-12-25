package es.dannarita.music;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;

/**
 * La ventana de compartir de Android, para la imagen y el vídeo de «Tu año en
 * un disco» (plan 35). El WebView no la tiene: navigator.share no existe ahí.
 *
 * Solo comparte ficheros de la carpeta compartir/ de la caché, que es donde los
 * deja la app; nada más del almacenamiento privado puede salir por aquí.
 */
@CapacitorPlugin(name = "Compartir")
public class CompartirPlugin extends Plugin {

    @PluginMethod
    public void enviar(PluginCall call) {
        String direccion = call.getString("uri", "");
        String tipo = call.getString("tipo", "image/png");
        try {
            String ruta = Uri.parse(direccion).getPath();
            File carpeta = new File(getContext().getCacheDir(), "compartir").getCanonicalFile();
            File fichero = new File(ruta == null ? "" : ruta).getCanonicalFile();
            if (!carpeta.equals(fichero.getParentFile()) || !fichero.isFile()) {
                call.reject("Ese fichero no se puede compartir");
                return;
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", fichero);
            Intent envio = new Intent(Intent.ACTION_SEND);
            envio.setType(tipo);
            envio.putExtra(Intent.EXTRA_STREAM, uri);
            // Con el ClipData, la ventana de compartir enseña la miniatura
            envio.setClipData(ClipData.newRawUri(null, uri));
            envio.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(envio, null));
            call.resolve();
        } catch (IOException | IllegalArgumentException e) {
            call.reject("No se pudo compartir", e);
        }
    }
}

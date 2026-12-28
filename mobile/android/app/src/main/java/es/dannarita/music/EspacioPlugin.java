package es.dannarita.music;

import android.os.Environment;
import android.os.StatFs;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * El espacio libre donde se guardan las canciones (Documentos), para decir si
 * caben las que faltan por descargar (plan 38). No necesita ningún permiso.
 */
@CapacitorPlugin(name = "Espacio")
public class EspacioPlugin extends Plugin {

    @PluginMethod
    public void libre(PluginCall call) {
        try {
            JSObject resultado = new JSObject();
            resultado.put("bytes", new StatFs(Environment.getExternalStorageDirectory().getPath()).getAvailableBytes());
            call.resolve(resultado);
        } catch (IllegalArgumentException e) {
            call.reject("Sin almacenamiento", e);
        }
    }
}

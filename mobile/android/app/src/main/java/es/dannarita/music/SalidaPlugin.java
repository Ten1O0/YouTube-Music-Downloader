package es.dannarita.music;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Las descargas de este móvil salen a YouTube por su propia conexión (plan 41).
 * El enlace solo está abierto mientras se descarga: lo abre y lo cierra
 * features/download/salida-movil.js. Avisa con «cerrada» si se corta.
 */
@CapacitorPlugin(name = "Salida")
public class SalidaPlugin extends Plugin {
    private static final String NUBE = "wss://music.dannarita.com/api/salida/enlace";
    private EnlaceSalida enlace;

    /** { ficha, datosMoviles, url (solo en las versiones de prueba) }. Contesta cuando ya se puede usar. */
    @PluginMethod
    public void abrir(PluginCall call) {
        String ficha = call.getString("ficha", "");
        if (ficha.isEmpty()) { call.reject("Falta la ficha"); return; }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) { call.reject("Android antiguo", "no"); return; }
        ConnectivityManager redes = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        Network red = redes.getActiveNetwork();
        NetworkCapabilities como = red == null ? null : redes.getNetworkCapabilities(red);
        if (como == null) { call.reject("Sin conexión", "sin_red"); return; }
        // Un Wi-Fi compartido desde otro móvil también gasta datos: se mira si se paga, no si es Wi-Fi
        if (!como.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) && !Boolean.TRUE.equals(call.getBoolean("datosMoviles"))) {
            call.reject("Con datos móviles no", "datos");
            return;
        }
        String url = BuildConfig.DEBUG ? call.getString("url", NUBE) : NUBE;
        soltar("otro enlace");
        final boolean[] contestado = {false};
        EnlaceSalida nuevo = new EnlaceSalida(red, new EnlaceSalida.Aviso() {
            @Override public void listo() {
                synchronized (contestado) { if (contestado[0]) return; contestado[0] = true; }
                call.resolve();
            }

            @Override public void cerrado(String motivo) {
                synchronized (contestado) {
                    if (!contestado[0]) { contestado[0] = true; call.reject(motivo, "no_abre"); return; }
                }
                JSObject datos = new JSObject();
                datos.put("motivo", motivo);
                notifyListeners("cerrada", datos);
            }
        });
        synchronized (this) { enlace = nuevo; }
        nuevo.abrir(url, ficha);
    }

    @PluginMethod
    public void cerrar(PluginCall call) {
        soltar("ya no hace falta");
        call.resolve();
    }

    private void soltar(String motivo) {
        EnlaceSalida viejo;
        synchronized (this) { viejo = enlace; enlace = null; }
        if (viejo != null) viejo.cerrar(motivo);
    }

    @Override
    protected void handleOnDestroy() {
        soltar("la app se cierra");
        super.handleOnDestroy();
    }
}

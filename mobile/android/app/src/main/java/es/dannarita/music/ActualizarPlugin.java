package es.dannarita.music;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * Actualizar la app sin pasar por la web (plan 39): baja la versión nueva a la
 * caché y abre la ventana de instalar de Android, que es quien decide.
 *
 * La dirección va escrita aquí: la página no puede pedir que se instale otra
 * cosa. Y antes de abrir la ventana, lo bajado tiene que ser esta misma app,
 * más nueva y con la misma firma que la instalada.
 */
@CapacitorPlugin(name = "Actualizar")
public class ActualizarPlugin extends Plugin {

    private static final String DIRECCION = "https://music.dannarita.com/ytmusic.apk";
    private static final long TAMANO_MAXIMO = 100L * 1024 * 1024;

    private volatile boolean cancelada = false;
    private volatile boolean bajando = false;

    /** Al arrancar ya actualizada, el instalador guardado sobra. */
    @Override
    public void load() {
        new Thread(() -> {
            File fichero = fichero();
            if (!bajando && fichero.exists() && !sirve(fichero, 0)) fichero.delete();
        }).start();
    }

    /** Baja la versión `version` (su versionCode) y la comprueba. Avisa con «progreso». */
    @PluginMethod
    public void descargar(PluginCall call) {
        // Antes de Android 7 la ventana de instalar no admite ficheros de la app
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
            call.reject("Este Android no lo admite", "no_admitido");
            return;
        }
        int version = call.getInt("version", 0);
        synchronized (this) {
            if (bajando) {
                call.reject("Ya se está bajando", "ocupada");
                return;
            }
            bajando = true;
            cancelada = false;
        }
        new Thread(() -> {
            File fichero = fichero();
            try {
                // Si ya se bajó y no se llegó a instalar, vale la misma
                if (!sirve(fichero, version)) {
                    bajar(direccion(call, version), fichero);
                    if (!sirve(fichero, version)) {
                        fichero.delete();
                        call.reject("Lo descargado no es la versión nueva de la app", "no_valida");
                        return;
                    }
                }
                if (cancelada) call.reject("Cancelada", "cancelada");
                else call.resolve();
            } catch (IOException | RuntimeException e) {
                fichero.delete();
                if (cancelada) call.reject("Cancelada", "cancelada");
                else call.reject("No se pudo descargar", "descarga", e);
            } finally {
                bajando = false;
            }
        }).start();
    }

    @PluginMethod
    public void cancelar(PluginCall call) {
        cancelada = true;
        call.resolve();
    }

    /**
     * Abre la ventana de instalar. La primera vez hay que permitir que esta app
     * instale aplicaciones: se abre ese ajuste y, al volver con él puesto, sigue.
     */
    @PluginMethod
    public void instalar(PluginCall call) {
        if (bajando || !sirve(fichero(), 0)) {
            call.reject("No hay una versión nueva descargada", "no_valida");
            return;
        }
        if (permitida()) {
            abrirInstalacion(call);
            return;
        }
        try {
            Uri app = Uri.parse("package:" + getContext().getPackageName());
            startActivityForResult(call, new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, app), "alVolverDelAjuste");
        } catch (ActivityNotFoundException e) {
            // Sin ese ajuste, lo pide la propia ventana de instalar
            abrirInstalacion(call);
        }
    }

    /** El ajuste no dice si se ha puesto o no: se mira. */
    @ActivityCallback
    private void alVolverDelAjuste(PluginCall call, ActivityResult resultado) {
        if (call == null) return;
        if (permitida()) abrirInstalacion(call);
        else call.reject("Falta permitir la instalación", "permiso");
    }

    private boolean permitida() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls();
    }

    private void abrirInstalacion(PluginCall call) {
        try {
            Context contexto = getContext();
            Uri uri = FileProvider.getUriForFile(contexto, contexto.getPackageName() + ".fileprovider", fichero());
            Intent ventana = new Intent(Intent.ACTION_VIEW);
            ventana.setDataAndType(uri, "application/vnd.android.package-archive");
            ventana.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(ventana);
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("No se pudo abrir la instalación", "instalar", e);
        }
    }

    private File fichero() {
        return new File(new File(getContext().getCacheDir(), "actualizacion"), "nueva.apk");
    }

    /**
     * La versión va en la dirección porque Cloudflare guarda el fichero unas
     * horas: sin ella, recién publicada una versión llegaría la anterior.
     */
    private String direccion(PluginCall call, int version) {
        String base = DIRECCION;
        // Solo en las compilaciones de prueba se puede bajar de otro sitio
        boolean deprueba = (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (deprueba) base = call.getString("direccion", DIRECCION);
        return base + "?v=" + version;
    }

    private void bajar(String direccion, File fichero) throws IOException {
        File carpeta = fichero.getParentFile();
        if (!carpeta.isDirectory() && !carpeta.mkdirs()) throw new IOException("Sin carpeta");
        HttpURLConnection conexion = (HttpURLConnection) new URL(direccion).openConnection();
        try {
            conexion.setConnectTimeout(15000);
            conexion.setReadTimeout(20000);
            // Sin comprimir: así se sabe el tamaño y la barra dice la verdad
            conexion.setRequestProperty("Accept-Encoding", "identity");
            if (conexion.getResponseCode() != 200) throw new IOException("Respuesta " + conexion.getResponseCode());
            long total = conexion.getContentLength();
            if (total > TAMANO_MAXIMO) throw new IOException("Demasiado grande");
            long hecho = 0;
            long avisado = 0;
            try (InputStream entrada = conexion.getInputStream(); OutputStream salida = new FileOutputStream(fichero)) {
                byte[] trozo = new byte[32 * 1024];
                int leido;
                while ((leido = entrada.read(trozo)) != -1) {
                    if (cancelada) throw new IOException("Cancelada");
                    salida.write(trozo, 0, leido);
                    hecho += leido;
                    if (hecho > TAMANO_MAXIMO) throw new IOException("Demasiado grande");
                    if (hecho == total || hecho - avisado >= 100 * 1024) {
                        avisado = hecho;
                        JSObject datos = new JSObject();
                        datos.put("hecho", hecho);
                        datos.put("total", total);
                        notifyListeners("progreso", datos);
                    }
                }
            }
            if (total >= 0 && hecho != total) throw new IOException("Descarga a medias");
        } finally {
            conexion.disconnect();
        }
    }

    /** ¿Es esta misma app, más nueva que la instalada (y al menos `minima`) y con su misma firma? */
    private boolean sirve(File fichero, int minima) {
        if (!fichero.isFile()) return false;
        PackageManager paquetes = getContext().getPackageManager();
        String nombre = getContext().getPackageName();
        try {
            PackageInfo nueva = paquetes.getPackageArchiveInfo(fichero.getPath(), conFirmas());
            PackageInfo instalada = paquetes.getPackageInfo(nombre, conFirmas());
            if (nueva == null || !nombre.equals(nueva.packageName)) return false;
            long version = PackageInfoCompat.getLongVersionCode(nueva);
            if (version <= PackageInfoCompat.getLongVersionCode(instalada) || version < minima) return false;
            Set<Signature> suyas = firmas(nueva);
            return !suyas.isEmpty() && suyas.equals(firmas(instalada));
        } catch (PackageManager.NameNotFoundException | RuntimeException e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private static int conFirmas() {
        // Las dos: en algunos Android, las nuevas llegan vacías al leer un fichero
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return PackageManager.GET_SIGNATURES;
        return PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES;
    }

    @SuppressWarnings("deprecation")
    private static Set<Signature> firmas(PackageInfo paquete) {
        Signature[] firmas = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && paquete.signingInfo != null) {
            firmas = paquete.signingInfo.getApkContentsSigners();
        }
        if (firmas == null || firmas.length == 0) firmas = paquete.signatures;
        return firmas == null ? new HashSet<>() : new HashSet<>(Arrays.asList(firmas));
    }
}

package es.dannarita.music;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.FileObserver;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.support.v4.media.MediaBrowserCompat.MediaItem;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.media.MediaBrowserServiceCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import androidx.media.session.MediaButtonReceiver;
import androidx.media.utils.MediaConstants;
import com.getcapacitor.JSObject;
import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;

/**
 * Lo que suena, para todo lo que no es la propia app: la notificación, la
 * pantalla de bloqueo, los auriculares, el Bluetooth del coche y Android Auto.
 *
 * Con la app abierta reproduce la web, y aquí solo se cuenta lo que hace y se
 * le pasan los botones. Con la app cerrada no hay web: responde el reproductor
 * de respaldo con la última cola. Todo pasa en el hilo principal, menos leer la
 * biblioteca del disco.
 */
public class MusicaService extends MediaBrowserServiceCompat {

    /** Lo que ha contado la web. Vive fuera del servicio: puede llegar antes de que arranque. */
    static final class Web {
        SesionPlugin plugin;
        boolean conCancion;
        boolean sonando;
        String src = "";
        String titulo = "";
        String artista = "";
        String album = "";
        Bitmap caratula;
        Uri direccion;
        long duracionMs;
        float velocidad = 1;
        private long posicionMs;
        private long en;

        void situar(long ms) { posicionMs = ms; en = SystemClock.elapsedRealtime(); }

        /** Al cambiar entre sonar y pausa, la posición de ahora mismo pasa a ser la de referencia. */
        void anclar() { en = SystemClock.elapsedRealtime(); }

        long posicion() {
            long va = sonando ? Math.round((SystemClock.elapsedRealtime() - en) * velocidad) : 0;
            return duracionMs > 0 ? Math.min(duracionMs, posicionMs + va) : posicionMs + va;
        }

        void vaciar() {
            plugin = null;
            conCancion = false;
            sonando = false;
            src = titulo = artista = album = "";
            caratula = null;
            direccion = null;
            duracionMs = 0;
            situar(0);
        }
    }

    static final Web WEB = new Web();
    private static MusicaService instancia;
    static MusicaService instancia() { return instancia; }

    private static final String TAG = "MusicaService";
    private static final String CANAL = "playback";
    private static final int AVISO = 1;
    private static final int LADO_CARATULA = 320;
    /** Con la app cerrada y en pausa, cuánto se queda la notificación antes de irse. */
    private static final long APAGADO_EN_PAUSA_MS = 10 * 60 * 1000;
    /** Cuánto se espera a que una orden del coche ponga algo a sonar. */
    private static final long APAGADO_SIN_NADA_MS = 5000;
    private static final long ACCIONES = PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE
        | PlaybackStateCompat.ACTION_PLAY_PAUSE | PlaybackStateCompat.ACTION_STOP
        | PlaybackStateCompat.ACTION_SKIP_TO_NEXT | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS
        | PlaybackStateCompat.ACTION_REWIND | PlaybackStateCompat.ACTION_FAST_FORWARD | PlaybackStateCompat.ACTION_SEEK_TO
        | PlaybackStateCompat.ACTION_PLAY_FROM_MEDIA_ID | PlaybackStateCompat.ACTION_PLAY_FROM_SEARCH;

    private final Handler principal = new Handler(Looper.getMainLooper());
    private final ExecutorService disco = Executors.newSingleThreadExecutor();
    private MediaSessionCompat sesion;
    private Reproductor respaldo;
    private VigiaAudio vigia;
    private Catalogo catalogo;
    private ColaGuardada guardada;
    private FileObserver cambios;
    private boolean enPrimerPlano = false;
    private boolean oyeDesconexion = false;
    /** La última canción, para enseñarla en pausa antes de que nadie reproduzca. */
    private Cola ultima;
    private Bitmap caratulaRespaldo;
    private String caratulaDe = "";

    static void arrancar(Context c) {
        try {
            ContextCompat.startForegroundService(c, new Intent(c, MusicaService.class));
        } catch (IllegalStateException e) {
            // Android 12+: desde segundo plano no siempre deja. La música suena igual
            Log.w(TAG, "No se pudo arrancar en primer plano: " + e);
        }
    }

    // ── Vida del servicio ──

    @Override
    public void onCreate() {
        super.onCreate();
        instancia = this;
        respaldo = new Reproductor(this, new Reproductor.Oyente() {
            @Override public void alCambiar() { alCambiarRespaldo(); }
            @Override public void alPerderAudio() {
                if (guardada.reanudar()) vigia.esperar(false);
                refrescar();
            }
        });
        vigia = new VigiaAudio(this, this::reproducir);
        catalogo = new Catalogo(this);
        guardada = new ColaGuardada(this);

        sesion = new MediaSessionCompat(this, "MusicDownloader");
        sesion.setCallback(new Botones());
        Intent abrir = new Intent(this, MainActivity.class);
        sesion.setSessionActivity(PendingIntent.getActivity(this, 0, abrir, PendingIntent.FLAG_IMMUTABLE));
        sesion.setActive(true);
        setSessionToken(sesion.getSessionToken());
        crearCanal();
        vigilarBiblioteca();
        refrescar();
        disco.execute(() -> {
            Cola cola = guardada.leer(this);
            principal.post(() -> { ultima = cola; refrescar(); });
        });
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Siempre lo primero: Android cierra la app si tarda unos segundos
        ponerEnPrimerPlano();
        if (intent != null && Intent.ACTION_MEDIA_BUTTON.equals(intent.getAction())) {
            MediaButtonReceiver.handleIntent(sesion, intent);
        }
        programarApagado();
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        principal.removeCallbacksAndMessages(null);
        vigia.cancelar();
        oirDesconexion(false);
        if (cambios != null) cambios.stopWatching();
        guardarRespaldo();
        respaldo.soltar();
        sesion.setActive(false);
        sesion.release();
        disco.shutdown();
        instancia = null;
        super.onDestroy();
    }

    private void ponerEnPrimerPlano() {
        try {
            Notification n = notificacion();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(AVISO, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(AVISO, n);
            enPrimerPlano = true;
        } catch (IllegalStateException e) {
            Log.w(TAG, "Sin primer plano: " + e);
        }
    }

    private void apagar() {
        vigia.cancelar();
        enPrimerPlano = false;
        stopForeground(true);
        // Si el coche sigue conectado, el servicio vive mientras lo esté
        stopSelf();
    }

    private final Runnable apagado = () -> {
        if (vigia.esperando()) programarApagado();
        else if (!hayQueSeguir()) apagar();
    };

    /** Con la app abierta se queda, como siempre; con ella cerrada, solo mientras hace falta. */
    private void programarApagado() {
        principal.removeCallbacks(apagado);
        if (hayQueSeguir()) return;
        principal.postDelayed(apagado, respaldo.cargado() ? APAGADO_EN_PAUSA_MS : APAGADO_SIN_NADA_MS);
    }

    private boolean hayQueSeguir() {
        return WEB.conCancion || respaldo.sonando();
    }

    // ── La web ──

    private boolean mandaLaWeb() { return WEB.conCancion && !respaldo.sonando(); }

    /** La web empieza o para. `esperar`: la ha parado el sistema, no el usuario. */
    void alCambiarWeb(boolean esperar) {
        if (WEB.sonando) {
            vigia.cancelar();
            if (respaldo.cargado()) respaldo.soltar();
            if (!enPrimerPlano) arrancar(this);
        } else if (esperar) {
            vigia.esperar(true);
        }
        if (!WEB.src.isEmpty()) guardada.guardarPosicion(WEB.src, WEB.posicion());
        refrescar();
        programarApagado();
    }

    void alCerrarWeb(boolean laCierraElUsuario) {
        boolean sonaba = WEB.sonando;
        String src = WEB.src;
        long posicion = WEB.posicion();
        if (!src.isEmpty()) guardada.guardarPosicion(src, posicion);
        vigia.cancelar();
        WEB.vaciar();
        disco.execute(() -> {
            Cola cola = guardada.leer(this);
            principal.post(() -> {
                ultima = cola;
                if (sonaba && !laCierraElUsuario && cola != null && cola.actual().src.equals(src)) {
                    respaldo.cargar(new Cola(cola.canciones, cola.indice, posicion, cola.repetir), true);
                } else if (!respaldo.sonando()) {
                    refrescar();
                    apagar();
                }
            });
        });
    }

    /** La app se abre mientras suena el respaldo: la web sigue donde estaba. */
    void darRelevo(JSObject r) throws JSONException {
        Cola cola = respaldo.instantanea();
        if (cola == null) return;
        r.put("sonando", respaldo.sonando());
        ponerEn(r, cola);
        vigia.cancelar();
        respaldo.soltar();
    }

    private static void ponerEn(JSObject r, Cola cola) throws JSONException {
        JSONArray canciones = new JSONArray();
        for (Cancion c : cola.canciones) canciones.put(c.aJson());
        r.put("canciones", canciones);
        r.put("indice", cola.indice);
        r.put("posicion", cola.posicionMs / 1000.0);
    }

    // ── Órdenes: a la web si está, y si no al respaldo ──

    private boolean aLaWeb(String accion, JSObject datos) {
        if (respaldo.cargado() || WEB.plugin == null || !WEB.conCancion || !WEB.plugin.escucha(accion)) return false;
        WEB.plugin.enviar(accion, datos);
        return true;
    }

    private boolean aLaWeb(String accion) { return aLaWeb(accion, new JSObject()); }

    private void reproducir() {
        vigia.cancelar();
        if (aLaWeb("play")) return;
        if (respaldo.cargado()) { respaldo.sonar(); return; }
        elegir(() -> {
            Cola cola = guardada.leer(this);
            return cola != null ? cola : catalogo.cualquiera();
        }, R.string.coche_sin_canciones);
    }

    private void pausar() {
        // Aunque ya esté en pausa: quien pulsa pausa no quiere que vuelva sola
        vigia.cancelar();
        if (respaldo.cargado()) respaldo.pausar();
        else if (WEB.conCancion && WEB.plugin != null) aLaWeb("pause");
        programarApagado();
    }

    private interface Buscador { Cola cola(); }

    /** Busca la cola en el disco, sin parar la interfaz, y la pone donde toque. */
    private void elegir(Buscador buscador, int siNoHay) {
        disco.execute(() -> {
            Cola cola = buscador.cola();
            principal.post(() -> {
                if (cola == null || cola.vacia()) { avisarError(siNoHay); return; }
                poner(cola);
            });
        });
    }

    private void poner(Cola cola) {
        vigia.cancelar();
        // Con la app abierta suena siempre en la web, también la primera
        if (!respaldo.cargado() && WEB.plugin != null && WEB.plugin.escucha("ponercola")) {
            JSObject datos = new JSObject();
            try {
                ponerEn(datos, cola);
                WEB.plugin.enviar("ponercola", datos);
                return;
            } catch (JSONException e) {
                Log.w(TAG, "Cola para la web: " + e);
            }
        }
        arrancar(this);
        respaldo.cargar(cola, true);
        guardarRespaldo();
    }

    private void avisarError(int texto) {
        sesion.setPlaybackState(new PlaybackStateCompat.Builder().setActions(ACCIONES)
            .setState(PlaybackStateCompat.STATE_ERROR, 0, 0)
            .setErrorMessage(PlaybackStateCompat.ERROR_CODE_APP_ERROR, getString(texto)).build());
    }

    private final class Botones extends MediaSessionCompat.Callback {
        @Override public void onPlay() { reproducir(); }
        @Override public void onPause() { pausar(); }
        @Override public void onStop() { pausar(); }
        @Override public void onSkipToNext() { if (!aLaWeb("nexttrack")) conRespaldo(respaldo::siguiente); }
        @Override public void onSkipToPrevious() { if (!aLaWeb("previoustrack")) conRespaldo(respaldo::anterior); }
        @Override public void onFastForward() { if (!aLaWeb("seekforward")) respaldo.ir(respaldo.posicion() + 10_000); }
        @Override public void onRewind() { if (!aLaWeb("seekbackward")) respaldo.ir(respaldo.posicion() - 10_000); }

        @Override
        public void onSeekTo(long ms) {
            JSObject datos = new JSObject();
            datos.put("seekTime", ms / 1000.0);
            if (!aLaWeb("seekto", datos)) respaldo.ir(ms);
        }

        @Override
        public void onPlayFromMediaId(String id, Bundle extras) {
            if (Catalogo.RECIENTE.equals(id)) reproducir();
            else elegir(() -> catalogo.colaDe(id), R.string.coche_sin_resultados);
        }

        @Override
        public void onPlayFromSearch(String consulta, Bundle extras) {
            if (consulta == null || consulta.trim().isEmpty()) reproducir();
            else elegir(() -> catalogo.buscar(consulta), R.string.coche_sin_resultados);
        }
    }

    /** Siguiente o anterior con la app cerrada y nada cargado: empieza por lo último. */
    private void conRespaldo(Runnable accion) {
        if (respaldo.cargado()) accion.run();
        else reproducir();
    }

    // ── El reproductor de respaldo ──

    private void alCambiarRespaldo() {
        guardarRespaldo();
        refrescar();
        programarApagado();
    }

    private String colaEnDisco = "";

    private void guardarRespaldo() {
        Cola cola = respaldo.instantanea();
        if (cola == null) return;
        ultima = cola;
        guardada.guardarPosicion(cola.actual().src, cola.posicionMs);
        String cual = System.identityHashCode(cola.canciones.get(0)) + "/" + cola.canciones.size() + "/" + cola.indice;
        if (cual.equals(colaEnDisco) || disco.isShutdown()) return;
        colaEnDisco = cual;
        disco.execute(() -> guardada.guardar(cola));
    }

    // ── Se corta el Bluetooth o se quitan los auriculares ──

    private final BroadcastReceiver desconexion = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            // Sin esto, al apagar el coche la música seguía por el altavoz del móvil
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(i.getAction())) pausar();
        }
    };

    private void oirDesconexion(boolean si) {
        if (si == oyeDesconexion) return;
        oyeDesconexion = si;
        if (si) {
            ContextCompat.registerReceiver(this, desconexion,
                new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY), ContextCompat.RECEIVER_NOT_EXPORTED);
        } else {
            unregisterReceiver(desconexion);
        }
    }

    // ── Lo que ve el sistema ──

    void refrescar() {
        boolean web = mandaLaWeb();
        Cancion c = web ? null : respaldo.cargado() ? respaldo.actual() : ultima == null ? null : ultima.actual();
        boolean sonando = web ? WEB.sonando : respaldo.sonando();
        long posicion = web ? WEB.posicion() : respaldo.cargado() ? respaldo.posicion() : ultima == null ? 0 : ultima.posicionMs;
        long duracion = web ? WEB.duracionMs : respaldo.cargado() ? respaldo.duracion() : c == null ? 0 : c.duracionMs;

        int estado = sonando ? PlaybackStateCompat.STATE_PLAYING
            : web || c != null ? PlaybackStateCompat.STATE_PAUSED : PlaybackStateCompat.STATE_NONE;
        sesion.setPlaybackState(new PlaybackStateCompat.Builder().setActions(ACCIONES)
            .setState(estado, posicion, sonando ? (web ? WEB.velocidad : 1) : 0).build());

        titulo = web ? WEB.titulo : c == null ? "" : c.titulo;
        artista = web ? WEB.artista : c == null ? "" : c.artista;
        imagen = web ? WEB.caratula : caratulaDelRespaldo(c);
        String firma = titulo + "\n" + artista + "\n" + duracion + "\n" + System.identityHashCode(imagen);
        if (!firma.equals(metadatosPuestos)) {
            metadatosPuestos = firma;
            Uri direccion = web ? WEB.direccion : c == null ? null : c.uriCaratula();
            sesion.setMetadata(new MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, titulo)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artista)
                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, web ? WEB.album : getString(R.string.app_name))
                .putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, imagen)
                // Las pantallas de los coches piden la dirección, no la imagen
                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, direccion == null ? null : direccion.toString())
                .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, duracion).build());
        }
        String aviso = firma + sonando;
        if (enPrimerPlano && !aviso.equals(avisoPuesto)) {
            avisoPuesto = aviso;
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(AVISO, notificacion());
        }
        oirDesconexion(sonando || vigia.esperando());
    }

    private String titulo = "";
    private String artista = "";
    private Bitmap imagen;
    private String metadatosPuestos = "";
    private String avisoPuesto = "";

    /** La carátula de una canción del disco. La primera vez se lee aparte y se refresca al llegar. */
    private Bitmap caratulaDelRespaldo(Cancion c) {
        if (c == null) return null;
        if (c.src.equals(caratulaDe)) return caratulaRespaldo;
        caratulaDe = c.src;
        caratulaRespaldo = null;
        File f = c.ficheroCaratula(this);
        if (f == null || disco.isShutdown()) return null;
        disco.execute(() -> {
            Bitmap leida = leerImagen(f);
            principal.post(() -> {
                if (leida == null || !c.src.equals(caratulaDe)) return;
                caratulaRespaldo = leida;
                refrescar();
            });
        });
        return null;
    }

    private static Bitmap leerImagen(File f) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(f.getPath(), o);
        // Pequeña: Binder no admite más de 1 MB por transacción
        int menor = Math.min(o.outWidth, o.outHeight);
        o.inJustDecodeBounds = false;
        o.inSampleSize = Math.max(1, Integer.highestOneBit(Math.max(1, menor / LADO_CARATULA)));
        Bitmap b = BitmapFactory.decodeFile(f.getPath(), o);
        if (b == null) return null;
        int lado = Math.min(b.getWidth(), b.getHeight());
        Bitmap cuadrada = Bitmap.createBitmap(b, (b.getWidth() - lado) / 2, (b.getHeight() - lado) / 2, lado, lado);
        return lado <= LADO_CARATULA ? cuadrada : Bitmap.createScaledBitmap(cuadrada, LADO_CARATULA, LADO_CARATULA, true);
    }

    private void crearCanal() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        // El mismo canal que antes: quien lo silenció lo sigue teniendo silenciado
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(
            new NotificationChannel(CANAL, getString(R.string.coche_canal), NotificationManager.IMPORTANCE_LOW));
    }

    private Notification notificacion() {
        boolean sonando = mandaLaWeb() ? WEB.sonando : respaldo.sonando();
        Intent abrir = new Intent(this, MainActivity.class);
        return new NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_notificacion)
            .setContentTitle(titulo.isEmpty() ? getString(R.string.app_name) : titulo)
            .setContentText(artista)
            .setLargeIcon(imagen)
            .setContentIntent(PendingIntent.getActivity(this, 0, abrir, PendingIntent.FLAG_IMMUTABLE))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            // Una sola acción en cada botón: con dos juntas, AndroidX no les da tecla y no hacen nada
            .addAction(R.drawable.ic_anterior, getString(R.string.coche_anterior), boton(PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS))
            .addAction(R.drawable.ic_atras_10, getString(R.string.coche_atras), boton(PlaybackStateCompat.ACTION_REWIND))
            .addAction(sonando ? R.drawable.ic_pausa : R.drawable.ic_reproducir, getString(sonando ? R.string.coche_pausar : R.string.coche_reproducir),
                boton(sonando ? PlaybackStateCompat.ACTION_PAUSE : PlaybackStateCompat.ACTION_PLAY))
            .addAction(R.drawable.ic_adelante_10, getString(R.string.coche_adelante), boton(PlaybackStateCompat.ACTION_FAST_FORWARD))
            .addAction(R.drawable.ic_siguiente, getString(R.string.coche_siguiente), boton(PlaybackStateCompat.ACTION_SKIP_TO_NEXT))
            .setStyle(new MediaStyle().setMediaSession(sesion.getSessionToken()).setShowActionsInCompactView(0, 2, 4))
            .build();
    }

    private PendingIntent boton(long accion) { return MediaButtonReceiver.buildMediaButtonPendingIntent(this, accion); }

    // ── Android Auto: la biblioteca ──

    @Override
    public BrowserRoot onGetRoot(String paquete, int uid, Bundle pistas) {
        // A una app cualquiera no se le enseña qué música tienes
        if (!deFiar(paquete, uid)) return new BrowserRoot(Catalogo.VACIA, null);
        Bundle extras = new Bundle();
        if (pistas != null && pistas.getBoolean(BrowserRoot.EXTRA_RECENT)) {
            // «Seguir escuchando», en los ajustes rápidos de Android tras reiniciar
            extras.putBoolean(BrowserRoot.EXTRA_RECENT, true);
            return new BrowserRoot(Catalogo.RECIENTE, extras);
        }
        extras.putBoolean(MediaConstants.BROWSER_SERVICE_EXTRAS_KEY_SEARCH_SUPPORTED, true);
        extras.putInt(MediaConstants.DESCRIPTION_EXTRAS_KEY_CONTENT_STYLE_PLAYABLE, MediaConstants.DESCRIPTION_EXTRAS_VALUE_CONTENT_STYLE_LIST_ITEM);
        return new BrowserRoot(Catalogo.RAIZ, extras);
    }

    /** El sistema, esta app y las que trae el móvil de fábrica: Android Auto, el asistente y el Bluetooth. */
    private boolean deFiar(String paquete, int uid) {
        if (uid == Process.myUid() || uid == Process.SYSTEM_UID) return true;
        boolean depuracion = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (depuracion || "com.google.android.projection.gearhead".equals(paquete)) return true;
        try {
            return (getPackageManager().getApplicationInfo(paquete, 0).flags & ApplicationInfo.FLAG_SYSTEM) != 0;
        } catch (PackageManager.NameNotFoundException e) {
            // Android 11+ no deja ver todos los paquetes; el uid sí dice si es de una app instalada
            return uid < Process.FIRST_APPLICATION_UID;
        }
    }

    @Override
    public void onLoadChildren(String id, Result<List<MediaItem>> resultado) {
        resultado.detach();
        disco.execute(() -> {
            if (!Catalogo.RECIENTE.equals(id)) { resultado.sendResult(catalogo.hijos(id)); return; }
            Cola cola = guardada.leer(this);
            resultado.sendResult(cola == null ? new ArrayList<>() : Collections.singletonList(catalogo.reciente(cola.actual())));
        });
    }

    @Override
    public void onSearch(String consulta, Bundle extras, Result<List<MediaItem>> resultado) {
        resultado.detach();
        disco.execute(() -> resultado.sendResult(catalogo.resultados(consulta)));
    }

    /** Con el coche conectado, una canción recién descargada aparece sin reconectar. */
    private void vigilarBiblioteca() {
        cambios = new FileObserver(getFilesDir().getPath(), FileObserver.CLOSE_WRITE | FileObserver.MOVED_TO) {
            @Override
            public void onEvent(int evento, String fichero) {
                if (fichero == null || !Catalogo.esSuyo(fichero)) return;
                principal.post(() -> {
                    notifyChildrenChanged(Catalogo.RAIZ);
                    for (String p : Catalogo.PESTANAS) notifyChildrenChanged(p);
                });
            }
        };
        cambios.startWatching();
    }
}

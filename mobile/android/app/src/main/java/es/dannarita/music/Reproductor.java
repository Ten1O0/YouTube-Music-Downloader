package es.dannarita.music;

import android.content.Context;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import androidx.media.AudioAttributesCompat;
import androidx.media.AudioFocusRequestCompat;
import androidx.media.AudioManagerCompat;
import java.io.File;

/**
 * El reproductor de respaldo: suena cuando la app está cerrada y no hay web que
 * reproduzca (el botón del coche, Android Auto). Solo canciones descargadas,
 * sin fundidos ni radio; al abrir la app, la web sigue por donde iba.
 */
final class Reproductor {
    interface Oyente {
        void alCambiar();
        /** Otra app se ha quedado con el audio del todo. */
        void alPerderAudio();
    }

    private static final String TAG = "Reproductor";
    private static final float VOLUMEN_BAJO = 0.25f;

    private final Context contexto;
    private final Oyente oyente;
    private final AudioManager audio;
    private final AudioFocusRequestCompat foco;
    private MediaPlayer mp;
    private boolean listo = false;
    private boolean quiereSonar = false;
    private boolean cortado = false; // en pausa por un corte temporal: sigue solo
    private boolean conFoco = false;
    private long alEmpezar = 0;
    private int fallos = 0;
    private boolean reintentada = false;
    /** Desde dónde y desde cuándo suena, por si se corta: tras un error ya no se le puede preguntar. */
    private long ancla = 0;
    private long anclaEn = 0;

    private Cola cola;
    private int indice;

    Reproductor(Context contexto, Oyente oyente) {
        this.contexto = contexto;
        this.oyente = oyente;
        this.audio = (AudioManager) contexto.getSystemService(Context.AUDIO_SERVICE);
        AudioAttributesCompat atributos = new AudioAttributesCompat.Builder()
            .setUsage(AudioAttributesCompat.USAGE_MEDIA)
            .setContentType(AudioAttributesCompat.CONTENT_TYPE_MUSIC).build();
        this.foco = new AudioFocusRequestCompat.Builder(AudioManagerCompat.AUDIOFOCUS_GAIN)
            .setAudioAttributes(atributos).setOnAudioFocusChangeListener(this::alCambiarFoco).build();
    }

    void cargar(Cola nueva, boolean sonar) {
        cola = nueva;
        indice = nueva.indice;
        fallos = 0;
        reintentada = false;
        preparar(nueva.posicionMs, sonar);
    }

    boolean cargado() { return cola != null && !cola.vacia(); }
    boolean sonando() { return quiereSonar && !cortado; }
    Cancion actual() { return cargado() ? cola.canciones.get(indice) : null; }

    long posicion() {
        if (mp == null || !listo) return alEmpezar;
        try { return mp.getCurrentPosition(); } catch (IllegalStateException e) { return 0; }
    }

    long duracion() {
        if (mp != null && listo) {
            try { return Math.max(0, mp.getDuration()); } catch (IllegalStateException e) { /* la guardada */ }
        }
        Cancion c = actual();
        return c == null ? 0 : c.duracionMs;
    }

    /** La cola tal y como está ahora, para que la web o el próximo arranque sigan igual. */
    Cola instantanea() {
        return cargado() ? new Cola(cola.canciones, indice, posicion(), cola.repetir) : null;
    }

    private void preparar(long posicionMs, boolean sonar) {
        soltarReproductor();
        quiereSonar = sonar;
        cortado = false;
        alEmpezar = posicionMs;
        Cancion c = actual();
        if (c == null) return;
        MediaPlayer nuevo = new MediaPlayer();
        mp = nuevo;
        try {
            File f = c.ficheroAudio(contexto);
            nuevo.setAudioAttributes((android.media.AudioAttributes) foco.getAudioAttributesCompat().unwrap());
            nuevo.setWakeMode(contexto, PowerManager.PARTIAL_WAKE_LOCK);
            nuevo.setDataSource(f.getPath());
            nuevo.setVolume(c.ganancia, c.ganancia);
            nuevo.setOnPreparedListener((m) -> {
                if (m != mp) return;
                listo = true;
                if (alEmpezar > 0) m.seekTo((int) alEmpezar);
                if (quiereSonar) arrancar();
                oyente.alCambiar();
            });
            nuevo.setOnCompletionListener((m) -> { if (m == mp) alTerminar(); });
            nuevo.setOnErrorListener((m, que, extra) -> {
                if (m == mp) alCortarse("error " + que + "/" + extra);
                return true;
            });
            nuevo.prepareAsync();
        } catch (Exception e) {
            alFallar(e.toString());
            return;
        }
        oyente.alCambiar();
    }

    private void arrancar() {
        if (!conFoco) conFoco = AudioManagerCompat.requestAudioFocus(audio, foco) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        if (!conFoco) { quiereSonar = false; return; }
        cortado = false;
        empezar();
        fallos = 0;
    }

    private void empezar() {
        ancla = posicion();
        anclaEn = SystemClock.elapsedRealtime();
        mp.start();
    }

    void sonar() {
        if (!cargado()) return;
        quiereSonar = true;
        if (mp == null) preparar(alEmpezar, true);
        else if (listo) { arrancar(); oyente.alCambiar(); }
    }

    void pausar() {
        quiereSonar = false;
        cortado = false;
        if (mp != null && listo && mp.isPlaying()) mp.pause();
        soltarFoco();
        oyente.alCambiar();
    }

    void ir(long ms) {
        alEmpezar = Math.max(0, ms);
        ancla = alEmpezar;
        anclaEn = SystemClock.elapsedRealtime();
        if (mp != null && listo) mp.seekTo((int) Math.min(alEmpezar, Math.max(0, mp.getDuration())));
        oyente.alCambiar();
    }

    void siguiente() { if (cargado()) mover(1, true); }

    void anterior() {
        if (!cargado()) return;
        // Como en la app: pasados 3 s, al principio de la misma
        if (posicion() > 3000 || (indice == 0 && cola.repetir != 1)) ir(0);
        else mover(-1, true);
    }

    private boolean mover(int paso, boolean sonar) {
        int n = cola.canciones.size();
        int destino = indice + paso;
        if (destino >= n || destino < 0) {
            if (cola.repetir != 1) return false;
            destino = (destino + n) % n;
        }
        indice = destino;
        reintentada = false;
        preparar(0, sonar);
        return true;
    }

    private void alTerminar() {
        if (cola.repetir == 2) { preparar(0, true); return; }
        if (!mover(1, true)) {
            // Se acabó la cola: en pausa al principio de la última
            pausar();
            ir(0);
        }
    }

    /** Si ya sonaba, lo que ha fallado es la salida de audio y no el fichero: la misma, por donde iba. */
    private void alCortarse(String motivo) {
        if (!listo || !quiereSonar || reintentada) { alFallar(motivo); return; }
        Log.w(TAG, "Se cortó, se reintenta: " + motivo);
        reintentada = true;
        preparar(ancla + (SystemClock.elapsedRealtime() - anclaEn), true);
    }

    private void alFallar(String motivo) {
        Log.w(TAG, "No suena «" + (actual() == null ? "" : actual().titulo) + "»: " + motivo);
        // Un fichero borrado o roto no para la música: la siguiente
        if (++fallos < cola.canciones.size() && mover(1, quiereSonar)) return;
        soltarReproductor();
        quiereSonar = false;
        soltarFoco();
        oyente.alCambiar();
    }

    private void alCambiarFoco(int cambio) {
        switch (cambio) {
            case AudioManager.AUDIOFOCUS_GAIN:
                volumen(1);
                if (cortado && quiereSonar && mp != null && listo) { cortado = false; empezar(); oyente.alCambiar(); }
                break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK:
                volumen(VOLUMEN_BAJO);
                break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
                if (!quiereSonar) break;
                cortado = true;
                if (mp != null && listo) mp.pause();
                oyente.alCambiar();
                break;
            case AudioManager.AUDIOFOCUS_LOSS:
                boolean sonaba = quiereSonar;
                pausar();
                if (sonaba) oyente.alPerderAudio();
                break;
            default:
        }
    }

    private void volumen(float parte) {
        Cancion c = actual();
        if (mp != null && c != null) mp.setVolume(c.ganancia * parte, c.ganancia * parte);
    }

    private void soltarFoco() {
        if (conFoco) AudioManagerCompat.abandonAudioFocusRequest(audio, foco);
        conFoco = false;
    }

    private void soltarReproductor() {
        listo = false;
        if (mp != null) mp.release();
        mp = null;
    }

    void soltar() {
        soltarReproductor();
        soltarFoco();
        quiereSonar = false;
        cortado = false;
        cola = null;
        alEmpezar = 0;
    }
}

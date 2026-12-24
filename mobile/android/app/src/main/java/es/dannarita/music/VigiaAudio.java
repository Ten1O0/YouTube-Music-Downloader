package es.dannarita.music;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

/**
 * Espera a que termine el audio de otra app para seguir con la música.
 *
 * Un vídeo de YouTube pide el audio «para siempre», y Android no avisa cuando
 * acaba: por eso la música no volvía. Con un corte temporal (una llamada, el
 * GPS) sí avisa, y el reproductor ya sigue solo. Aquí se mira si queda algo
 * sonando y, tras unos segundos de silencio, se avisa.
 */
final class VigiaAudio {
    private static final long CADA_MS = 1000;
    /** Al principio se mira más seguido: un audio muy corto acababa antes de la primera mirada. */
    private static final long CADA_AL_PRINCIPIO_MS = 250;
    private static final long PRINCIPIO_MS = 15_000;
    /** Silencio seguido que hace falta: entre un vídeo y el siguiente, o un anuncio, hay huecos. */
    private static final long SILENCIO_MS = 3000;
    /** Tras tanto rato con otra cosa, que la música vuelva sola sorprende más que ayuda. */
    private static final long MAXIMO_MS = 30 * 60 * 1000;
    /** El WebView tarda unos 10 s en soltar su salida de audio tras pausar: mientras, cuenta como «algo sonando». */
    private static final long SALIDA_PROPIA_MS = 12_000;

    private final AudioManager audio;
    private final Handler reloj = new Handler(Looper.getMainLooper());
    private final Runnable alAcabar;
    private boolean esperando = false;
    private boolean conSalidaPropia;
    private boolean oido;
    private long desde;
    private long silencioDesde;

    VigiaAudio(Context c, Runnable alAcabar) {
        this.audio = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        this.alAcabar = alAcabar;
    }

    /** @param conSalidaPropia si lo pausado es el audio de la web, que tarda en soltar la salida */
    void esperar(boolean conSalidaPropia) {
        cancelar();
        this.conSalidaPropia = conSalidaPropia;
        esperando = true;
        oido = false;
        desde = SystemClock.elapsedRealtime();
        silencioDesde = 0;
        reloj.postDelayed(mirar, CADA_AL_PRINCIPIO_MS);
    }

    void cancelar() {
        esperando = false;
        reloj.removeCallbacks(mirar);
    }

    boolean esperando() { return esperando; }

    private final Runnable mirar = new Runnable() {
        @Override
        public void run() {
            if (!esperando) return;
            long ahora = SystemClock.elapsedRealtime();
            if (ahora - desde > MAXIMO_MS) { cancelar(); return; }
            if (otroSuena(ahora)) {
                oido = true;
                silencioDesde = 0;
            } else if (silencioDesde == 0) {
                silencioDesde = ahora;
            } else if (oido && ahora - silencioDesde >= SILENCIO_MS) {
                cancelar();
                alAcabar.run();
                return;
            }
            reloj.postDelayed(this, !oido && ahora - desde < PRINCIPIO_MS ? CADA_AL_PRINCIPIO_MS : CADA_MS);
        }
    };

    private boolean otroSuena(long ahora) {
        // Una llamada, o alguien usando el micrófono (el asistente escucha en silencio)
        if (audio.getMode() != AudioManager.MODE_NORMAL) return true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && !audio.getActiveRecordingConfigurations().isEmpty()) return true;
        boolean puedeSerPropia = conSalidaPropia && ahora - desde < SALIDA_PROPIA_MS;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return !puedeSerPropia && audio.isMusicActive();

        int suenan = 0;
        boolean propia = false;
        for (AudioPlaybackConfiguration c : audio.getActivePlaybackConfigurations()) {
            AudioAttributes a = c.getAudioAttributes();
            if (esAviso(a.getUsage())) continue;
            // Android no dice de quién es cada una; la del WebView no declara su contenido
            if (puedeSerPropia && !propia && a.getUsage() == AudioAttributes.USAGE_MEDIA
                && a.getContentType() == AudioAttributes.CONTENT_TYPE_UNKNOWN) {
                propia = true;
                continue;
            }
            suenan++;
        }
        return suenan > 0;
    }

    private static boolean esAviso(int uso) {
        return uso == AudioAttributes.USAGE_NOTIFICATION
            || uso == AudioAttributes.USAGE_NOTIFICATION_EVENT
            || uso == AudioAttributes.USAGE_ASSISTANCE_SONIFICATION;
    }
}

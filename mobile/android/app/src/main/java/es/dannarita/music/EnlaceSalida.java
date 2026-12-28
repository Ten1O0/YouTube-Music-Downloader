package es.dannarita.music;

import android.net.Network;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

/**
 * El enlace con la nube para que las descargas de este móvil salgan por su
 * conexión (plan 41). El otro lado es backend/salida_movil.py, con el mismo
 * formato: tipo (1 byte), número de conexión (4) y contenido.
 *
 * La nube pide abrir conexiones y aquí se abren solo con YouTube, por HTTPS y
 * nunca hacia la red de casa. Lo que pasa va cifrado entre la nube y YouTube.
 */
class EnlaceSalida extends WebSocketListener {
    interface Aviso {
        void listo();
        void cerrado(String motivo);
    }

    private static final int ABRIR = 1, ABIERTA = 2, DATOS = 3, CERRAR = 4, CREDITO = 5;
    static final int VENTANA = 512 * 1024;
    /** Lo que se manda sin que la nube diga que lo ha gastado. Con más, una subida lenta se atasca y todo llega tarde. */
    static final int SUBIDA = 128 * 1024;
    private static final int TROZO = 32 * 1024;
    private static final int MAX_CONEXIONES = 24;
    private static final byte[] FIN = new byte[0];

    private final Network red;
    private final Aviso aviso;
    private final OkHttpClient cliente;
    private final ExecutorService hilos = Executors.newCachedThreadPool();
    private final Map<Integer, Conexion> conexiones = new ConcurrentHashMap<>();
    private volatile WebSocket ws;
    private volatile boolean terminado;

    EnlaceSalida(Network red, Aviso aviso) {
        this.red = red;
        this.aviso = aviso;
        cliente = new OkHttpClient.Builder()
            .socketFactory(red.getSocketFactory())
            .dns(host -> Arrays.asList(red.getAllByName(host)))
            .connectTimeout(6, TimeUnit.SECONDS)
            .pingInterval(60, TimeUnit.SECONDS)
            .retryOnConnectionFailure(false)
            .build();
    }

    void abrir(String url, String ficha) {
        ws = cliente.newWebSocket(new Request.Builder().url(url).header("Authorization", "Bearer " + ficha)
            .header("X-Ventana", String.valueOf(SUBIDA)).build(), this);
    }

    void cerrar(String motivo) {
        synchronized (this) {
            if (terminado) return;
            terminado = true;
        }
        if (ws != null && !ws.close(1000, null)) ws.cancel();
        for (Conexion c : conexiones.values()) c.soltar();
        conexiones.clear();
        hilos.shutdownNow();
        cliente.dispatcher().executorService().shutdown();
        aviso.cerrado(motivo);
    }

    /** Solo YouTube: lo mismo que comprueba la nube, por si alguien se hiciera pasar por ella. */
    static boolean permitido(String host) {
        String h = host.toLowerCase(Locale.ROOT);
        if (!h.matches("[a-z0-9.-]{1,250}")) return false;
        for (String b : new String[] {"youtube.com", "googlevideo.com", "ytimg.com", "youtubei.googleapis.com"}) {
            if (h.equals(b) || h.endsWith("." + b)) return true;
        }
        return false;
    }

    /** Una dirección de la red de casa o del propio móvil no puede ser YouTube. */
    static boolean publica(InetAddress d) {
        byte[] b = d.getAddress();
        boolean unicaLocal = b.length == 16 && (b[0] & 0xfe) == 0xfc;
        boolean deOperadora = b.length == 4 && (b[0] & 0xff) == 100 && (b[1] & 0xc0) == 64;
        return !(d.isLoopbackAddress() || d.isAnyLocalAddress() || d.isLinkLocalAddress() || d.isSiteLocalAddress()
            || d.isMulticastAddress() || unicaLocal || deOperadora);
    }

    // ─── Lo que llega de la nube ───

    @Override
    public void onMessage(WebSocket ws, ByteString mensaje) {
        if (mensaje.size() < 5) { cerrar("mensaje mal formado"); return; }
        ByteBuffer m = mensaje.asByteBuffer();
        int tipo = m.get(), numero = m.getInt();
        byte[] contenido = new byte[m.remaining()];
        m.get(contenido);
        if (tipo == ABIERTA && numero == 0) { aviso.listo(); return; }
        if (tipo == ABRIR) { empezar(numero, new String(contenido, StandardCharsets.US_ASCII)); return; }
        Conexion c = conexiones.get(numero);
        if (c == null) return;
        if (tipo == DATOS) c.escribir(contenido);
        else if (tipo == CREDITO && contenido.length == 4) c.sumarCredito(ByteBuffer.wrap(contenido).getInt());
        else if (tipo == CERRAR) c.soltar();
    }

    @Override
    public void onClosing(WebSocket ws, int codigo, String motivo) { cerrar("la nube lo ha cerrado (" + codigo + ")"); }

    @Override
    public void onFailure(WebSocket ws, Throwable t, Response r) { cerrar(String.valueOf(t.getMessage())); }

    private void mandar(int tipo, int numero, byte[] contenido, int largo) {
        ByteBuffer m = ByteBuffer.allocate(5 + largo).put((byte) tipo).putInt(numero).put(contenido, 0, largo);
        m.flip();
        WebSocket w = ws;
        if (w != null) w.send(ByteString.of(m));
    }

    private void empezar(int numero, String host) {
        if (terminado || conexiones.size() >= MAX_CONEXIONES || !permitido(host)) {
            mandar(CERRAR, numero, FIN, 0);
            return;
        }
        Conexion c = new Conexion(numero);
        conexiones.put(numero, c);
        try {
            hilos.execute(() -> c.vivir(host));
        } catch (java.util.concurrent.RejectedExecutionException e) {
            conexiones.remove(numero);
        }
    }

    /** Una conexión con YouTube. */
    private class Conexion {
        final int numero;
        private final LinkedBlockingQueue<byte[]> porEscribir = new LinkedBlockingQueue<>();
        private int credito = SUBIDA;
        private int sinGastar;
        private volatile Socket fuera;
        private volatile boolean cerrada;

        Conexion(int numero) { this.numero = numero; }

        void vivir(String host) {
            try {
                fuera = conectar(host);
                if (cerrada) return;
                mandar(ABIERTA, numero, FIN, 0);
                hilos.execute(this::haciaYouTube);
                desdeYouTube();
            } catch (IOException | InterruptedException | java.util.concurrent.RejectedExecutionException e) {
                /* cortada: la nube lo ve y decide por dónde seguir */
            } finally {
                soltar();
                conexiones.remove(numero);
                mandar(CERRAR, numero, FIN, 0);
            }
        }

        /** Prueba todas las direcciones: hay operadoras solo con IPv6. */
        private Socket conectar(String host) throws IOException {
            IOException fallo = new IOException("sin direcciones");
            for (InetAddress d : red.getAllByName(host)) {
                if (!publica(d)) continue;
                Socket s = red.getSocketFactory().createSocket();
                try {
                    s.connect(new InetSocketAddress(d, 443), 6_000);
                    s.setTcpNoDelay(true);
                    return s;
                } catch (IOException e) {
                    fallo = e;
                    s.close();
                }
            }
            throw fallo;
        }

        private void desdeYouTube() throws IOException, InterruptedException {
            byte[] trozo = new byte[TROZO];
            InputStream entra = fuera.getInputStream();
            for (int n; (n = entra.read(trozo)) > 0; ) {
                synchronized (this) {
                    while (credito < n && !cerrada) wait();
                    credito -= n;
                }
                if (cerrada) return;
                mandar(DATOS, numero, trozo, n);
            }
        }

        private void haciaYouTube() {
            try {
                OutputStream sale = fuera.getOutputStream();
                for (byte[] b; (b = porEscribir.take()) != FIN; ) {
                    sale.write(b);
                    synchronized (this) { sinGastar -= b.length; }
                    mandar(CREDITO, numero, ByteBuffer.allocate(4).putInt(b.length).array(), 4);
                }
            } catch (IOException | InterruptedException e) {
                soltar();
            }
        }

        void escribir(byte[] b) {
            synchronized (this) { sinGastar += b.length; }
            if (sinGastar > VENTANA) { cerrar("más datos de los acordados"); return; }
            if (b.length > 0) porEscribir.add(b);
        }

        synchronized void sumarCredito(int n) {
            credito = (int) Math.min(SUBIDA, (long) credito + Math.max(0, n));
            notifyAll();
        }

        void soltar() {
            synchronized (this) { cerrada = true; notifyAll(); }
            porEscribir.add(FIN);
            Socket s = fuera;
            try { if (s != null) s.close(); } catch (IOException e) { /* ya estaba */ }
        }
    }
}

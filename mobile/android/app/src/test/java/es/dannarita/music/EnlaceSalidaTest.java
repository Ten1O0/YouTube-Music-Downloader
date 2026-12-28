package es.dannarita.music;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.net.InetAddress;
import org.junit.Test;

/** Adónde puede salir la nube a través del móvil (plan 41): a YouTube y a nada más. */
public class EnlaceSalidaTest {

    @Test
    public void soloYouTube() {
        for (String bien : new String[] {"www.youtube.com", "youtube.com", "rr3---sn-h5q7kn7l.googlevideo.com", "I.YTIMG.COM", "youtubei.googleapis.com"}) {
            assertTrue(bien, EnlaceSalida.permitido(bien));
        }
        for (String mal : new String[] {"", "malyoutube.com", "youtube.com.malo.es", "192.168.1.1", "localhost", "storage.googleapis.com", "youtube.com:80", "a@youtube.com", "youtube.com\n"}) {
            assertFalse(mal, EnlaceSalida.permitido(mal));
        }
    }

    @Test
    public void nuncaALaRedDeCasa() throws Exception {
        for (String mal : new String[] {"127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.102", "169.254.1.1", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fe80::1", "fd00::1", "::ffff:192.168.1.1"}) {
            assertFalse(mal, EnlaceSalida.publica(InetAddress.getByName(mal)));
        }
        for (String bien : new String[] {"142.250.184.14", "2a00:1450:4003:80f::200e", "100.128.0.1"}) {
            assertTrue(bien, EnlaceSalida.publica(InetAddress.getByName(bien)));
        }
    }
}

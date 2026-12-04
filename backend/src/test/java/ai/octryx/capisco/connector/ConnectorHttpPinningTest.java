package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The socket goes to the address the policy checked: one lookup, no second (rebindable) resolution. */
class ConnectorHttpPinningTest {

    private HttpServer server;
    private final List<String> hits = new CopyOnWriteArrayList<>();
    private final ConnectorHttp http = new ConnectorHttp(Duration.ofSeconds(1), Duration.ofSeconds(3), 10_000);

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            hits.add(ex.getRequestHeaders().getFirst("Host"));
            ex.sendResponseHeaders(204, -1);
            ex.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private URI uri(String host) {
        return URI.create("http://" + host + ":" + server.getAddress().getPort() + "/x");
    }

    @Test
    void connectsToTheCheckedAddressAndKeepsTheHostName() {
        AtomicInteger lookups = new AtomicInteger();
        var policy = ConnectorPolicy.parse("{\"internalHosts\":[\"pinned.invalid\"]}", true).withResolver(host -> {
            lookups.incrementAndGet();
            return new InetAddress[]{InetAddress.getByAddress(host, new byte[]{127, 0, 0, 1})};
        });
        // ".invalid" never resolves in real DNS: the request only arrives through the policy's lookup.
        var answer = http.exchange(policy, "GET", uri("pinned.invalid"), Map.of(), null, null);
        assertEquals(204, answer.status());
        assertEquals(1, lookups.get());
        assertEquals(List.of("pinned.invalid:" + server.getAddress().getPort()), hits);
    }

    @Test
    void aNameThatNowPointsToLoopbackIsRefusedBeforeConnecting() {
        var policy = ConnectorPolicy.parse("", false).withResolver(host ->
                new InetAddress[]{InetAddress.getByAddress(host, new byte[]{127, 0, 0, 1})});
        var e = assertThrows(ConnectorException.class,
                () -> http.exchange(policy, "GET", URI.create("https://rebind.example.com:" + server.getAddress().getPort() + "/x"),
                        Map.of(), null, null));
        assertEquals("policyDenied", e.code());
        assertTrue(hits.isEmpty());
    }

    @Test
    void aNameThatNowPointsToMetadataIsRefused() {
        var policy = ConnectorPolicy.parse("{\"allowPrivateNetworks\":true}", true).withResolver(host ->
                new InetAddress[]{InetAddress.getByName("fd00:ec2::254")});
        var e = assertThrows(ConnectorException.class,
                () -> http.exchange(policy, "GET", URI.create("https://api.example.com/x"), Map.of(), null, null));
        assertEquals("policyDenied", e.code());
    }
}

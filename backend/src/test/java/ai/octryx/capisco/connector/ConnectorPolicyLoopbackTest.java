package ai.octryx.capisco.connector;

import ai.octryx.capisco.connector.rest.RestConnector;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Loopback targets are reachable only when the operator lists them in the policy's {@code loopbackHosts}. */
class ConnectorPolicyLoopbackTest extends ConnectorFrameworkFixture {

    private static String denial(ConnectorPolicy policy, String url) {
        try {
            policy.approve(url);
            return "allowed";
        } catch (ConnectorException e) {
            return e.code();
        }
    }

    @Test
    void aListedAddressAndPortIsAllowedAndNothingElse() {
        var policy = ConnectorPolicy.parse("{\"loopbackHosts\":[\"127.0.0.1:55625\",\"[::1]:55626\"]}", false);
        assertEquals("allowed", denial(policy, "http://127.0.0.1:55625"));
        assertEquals("allowed", denial(policy, "http://[::1]:55626/api"));
        assertEquals("policyDenied", denial(policy, "http://127.0.0.1:5432"), "another port of the same host");
        assertEquals("policyDenied", denial(policy, "http://localhost:55625"), "a name not listed");
        assertEquals("policyDenied", denial(policy, "http://127.0.0.2:55625"));
        assertEquals(List.of("127.0.0.1:55625", "[::1]:55626"), policy.view().loopbackHosts());
    }

    @Test
    void aHostWithoutPortAllowsEveryPortAndItsResolvedAddress() {
        var policy = ConnectorPolicy.parse("{\"loopbackHosts\":[\"localhost\"]}", false);
        assertEquals("allowed", denial(policy, "http://localhost:8080"));
        assertDoesNotThrow(() -> policy.resolve("localhost"));
        assertEquals("policyDenied", denial(policy, "http://127.0.0.1:8080"), "the address itself is not listed");
    }

    @Test
    void withoutAnEntryLoopbackStaysClosed() {
        for (var json : List.of("", "{}", "{\"allowedHosts\":[\"127.0.0.1\"]}")) {
            var policy = ConnectorPolicy.parse(json, false);
            assertEquals("policyDenied", denial(policy, "http://127.0.0.1:55625"), json);
            assertEquals("policyDenied", denial(policy, "http://localhost:55625"), json);
            assertThrows(ConnectorException.class, () -> policy.resolve("localhost"), json);
        }
    }

    @Test
    void aConnectorReachesAListedLoopbackService() {
        int port = server.getAddress().getPort();
        var policy = ConnectorPolicy.parse("{\"loopbackHosts\":[\"127.0.0.1:" + port + "\"]}", false);
        var r = new ConnectorRegistry(List.of(new RestConnector()),
                List.of(target("svc", base, "NONE", List.of("USER"), null, ITEMS)), List.of(), policy,
                new ConnectorHttp(Duration.ofMillis(500), Duration.ofMillis(800), 1000), (a, id, d) -> { }, null, null);
        assertEquals(2, provider(r, "connector.svc.items").read(Map.of(), 2).rows().size());

        var closed = new ConnectorRegistry(List.of(new RestConnector()),
                List.of(target("svc", base, "NONE", List.of("USER"), null, ITEMS)), List.of(),
                ConnectorPolicy.parse("{\"loopbackHosts\":[\"127.0.0.1:1\"]}", false),
                new ConnectorHttp(Duration.ofMillis(500), Duration.ofMillis(800), 1000), (a, id, d) -> { }, null, null);
        assertTrue(closed.provider("connector.svc.items").isEmpty(), "another port leaves the target out");
    }
}

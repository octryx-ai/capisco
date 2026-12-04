package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.ModuleServiceConnections.Endpoint;
import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.connector.ConnectorServiceConnections.Connection;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

/** The module view of service connections: names, endpoint, and headers resolved per call. */
class ModuleServiceConnectionsAdapterTest {

    final Map<String, Connection> rows = new HashMap<>();
    final AtomicInteger secretReads = new AtomicInteger();

    final ConnectorServiceConnections platform = new ConnectorServiceConnections() {
        @Override public Optional<Connection> find(String name) { return Optional.ofNullable(rows.get(name)); }
        @Override public String fingerprint() { return ""; }
    };

    ModuleServiceConnectionsAdapter adapter(String... names) {
        return new ModuleServiceConnectionsAdapter(platform, () -> Arrays.asList(names));
    }

    Connection connection(String name, AuthMode mode, String header, String user, Integer timeout,
                          boolean active, String secret) {
        return new Connection(name, "http://127.0.0.1:9090", mode, header, user, timeout, active,
                () -> { secretReads.incrementAndGet(); return secret; });
    }

    @Test
    void namesAreSortedDistinctAndWithoutBlanks() {
        assertEquals(List.of("alpha", "delta-workbench", "zeta"),
                adapter("zeta", "delta-workbench", "", null, "alpha", "zeta").names());
    }

    @Test
    void unknownOrBlankNameIsEmpty() {
        assertTrue(adapter().find("missing").isEmpty());
        assertTrue(adapter().find(null).isEmpty());
    }

    @Test
    void bearerSecretIsReadOnlyWhenTheHeadersAreAskedFor() {
        rows.put("wb", connection("wb", AuthMode.BEARER, null, null, 5000, true, "s3cret"));
        Endpoint e = adapter("wb").find("wb").orElseThrow();
        assertEquals("wb", e.name());
        assertEquals("http://127.0.0.1:9090", e.baseUrl());
        assertEquals(5000, e.timeoutMs());
        assertTrue(e.active());
        assertEquals(0, secretReads.get(), "finding a connection must not touch the secret");

        assertEquals(Map.of("Authorization", "Bearer s3cret"), e.authHeaders().get());
        assertEquals(1, secretReads.get());
        e.authHeaders().get();
        assertEquals(2, secretReads.get(), "resolved per call, never cached");
        assertFalse(e.toString().contains("s3cret"));
    }

    @Test
    void headerModeUsesTheConfiguredHeaderName() {
        rows.put("wb", connection("wb", AuthMode.HEADER, " X-Api-Key ", null, null, true, "k"));
        assertEquals(Map.of("X-Api-Key", "k"), adapter().find("wb").orElseThrow().authHeaders().get());
    }

    @Test
    void basicEncodesUserAndSecret() {
        rows.put("wb", connection("wb", AuthMode.BASIC, null, "user", null, true, "pä:ss"));
        String expected = "Basic " + Base64.getEncoder()
                .encodeToString("user:pä:ss".getBytes(StandardCharsets.UTF_8));
        assertEquals(Map.of("Authorization", expected), adapter().find("wb").orElseThrow().authHeaders().get());
    }

    @Test
    void noneSendsNothingAndNeverReadsTheSecret() {
        rows.put("wb", connection("wb", AuthMode.NONE, null, null, null, true, "unused"));
        assertEquals(Map.of(), adapter().find("wb").orElseThrow().authHeaders().get());
        assertEquals(0, secretReads.get());
    }

    @Test
    void missingSecretOrHeaderNameSendsNoHeader() {
        rows.put("a", connection("a", AuthMode.BEARER, null, null, null, true, null));
        rows.put("b", connection("b", AuthMode.HEADER, " ", null, null, true, "k"));
        rows.put("c", connection("c", null, null, null, null, true, "k"));
        for (String n : List.of("a", "b", "c")) {
            assertEquals(Map.of(), adapter().find(n).orElseThrow().authHeaders().get(), n);
        }
    }

    @Test
    void defaultTimeoutAndInactiveFlagPassThrough() {
        rows.put("wb", connection("wb", AuthMode.NONE, null, null, null, false, null));
        rows.put("zero", connection("zero", AuthMode.NONE, null, null, 0, true, null));
        Endpoint e = adapter().find("wb").orElseThrow();
        assertEquals(ModuleServiceConnectionsAdapter.DEFAULT_TIMEOUT_MS, e.timeoutMs());
        assertFalse(e.active());
        assertEquals(ModuleServiceConnectionsAdapter.DEFAULT_TIMEOUT_MS,
                adapter().find("zero").orElseThrow().timeoutMs());
    }
}

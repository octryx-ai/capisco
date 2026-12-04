package ai.octryx.capisco.connector;

import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.connector.ConnectorContract.*;
import ai.octryx.capisco.connector.rest.RestConnector;
import org.junit.jupiter.api.Test;
import java.nio.file.Files;
import java.time.Duration;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

/** Target origins are approved on the server, bad targets stay out, and credential files are capped. */
class ConnectorTargetOriginTest extends ConnectorFrameworkFixture {
    @Test
    void credentialFilesAreSizeCappedAndSingleLine() throws Exception {
        Files.writeString(token, "x".repeat(9000));
        assertEquals(
                "pageProvider.connector.credentialUnavailable",
                providerError(standard(), "connector.rest.items", Map.of()));
        Files.writeString(token, "line1\nline2");
        assertEquals(
                "pageProvider.connector.credentialUnavailable",
                providerError(standard(), "connector.rest.items", Map.of()));
        assertTrue(calls.isEmpty());
    }

    @Test
    void originsAreServerApprovedAndBadTargetsAreLeftOutAlone() {
        var ok = target("good", base, "NONE", null, null, ITEMS);
        var r =
                new ConnectorRegistry(
                        List.of(new RestConnector()),
                        List.of(
                                target(
                                        "ext-http",
                                        "http://example.com",
                                        "NONE",
                                        null,
                                        null,
                                        read("a", "/a")),
                                target(
                                        "userinfo",
                                        "https://u:p@host.example",
                                        "NONE",
                                        null,
                                        null,
                                        read("b", "/b")),
                                target(
                                        "query",
                                        "https://host.example?x=1",
                                        "NONE",
                                        null,
                                        null,
                                        read("c", "/c")),
                                target(
                                        "unknown-cred",
                                        "https://host.example",
                                        "missing",
                                        null,
                                        null,
                                        read("d", "/d")),
                                target(
                                        "bad-op",
                                        "https://host.example",
                                        "NONE",
                                        null,
                                        null,
                                        "{\"id\":\"e\",\"method\":\"POST\",\"path\":\"/e\",\"columns\":[{\"name\":\"v\"}]}"),
                                target(
                                        "bad-placeholder",
                                        "https://host.example",
                                        "NONE",
                                        null,
                                        null,
                                        "{\"id\":\"f\",\"path\":\"/f/{nope}\",\"columns\":[{\"name\":\"v\"}]}"),
                                target(
                                        "optional-path",
                                        "https://host.example",
                                        "NONE",
                                        null,
                                        null,
                                        "{\"id\":\"g\",\"path\":\"/g/{k}\",\"params\":[{\"name\":\"k\"}],\"columns\":[{\"name\":\"v\"}]}"),
                                target(
                                        "internal",
                                        "http://catalog:5000",
                                        "NONE",
                                        null,
                                        null,
                                        read("h", "/h")),
                                target(
                                        "svc-host",
                                        "http://api.tools.svc.cluster.local",
                                        "NONE",
                                        null,
                                        null,
                                        read("i", "/i")),
                                target(
                                        "tls",
                                        "https://git.example",
                                        "NONE",
                                        null,
                                        null,
                                        read("j", "/j")),
                                ok),
                        List.of(),
                        true,
                        new ConnectorHttp(Duration.ofMillis(500), Duration.ofMillis(800), 1000),
                        (a, b, c) -> {});
        var problems = new TreeMap<String, String>();
        r.catalogue()
                .targets()
                .forEach(t -> problems.put(t.targetRef(), t.problem() == null ? "OK" : "PROBLEM"));
        assertEquals(
                Set.of(
                        "ext-http",
                        "userinfo",
                        "query",
                        "unknown-cred",
                        "bad-op",
                        "bad-placeholder",
                        "optional-path"),
                problems.entrySet().stream()
                        .filter(e -> e.getValue().equals("PROBLEM"))
                        .map(Map.Entry::getKey)
                        .collect(java.util.stream.Collectors.toSet()));
        assertEquals(
                Set.of("internal", "svc-host", "tls", "good"),
                problems.entrySet().stream()
                        .filter(e -> e.getValue().equals("OK"))
                        .map(Map.Entry::getKey)
                        .collect(java.util.stream.Collectors.toSet()));
        assertEquals(
                List.of(
                        "connector.good.items",
                        "connector.internal.h",
                        "connector.svc-host.i",
                        "connector.tls.j"),
                r.providers().stream().map(PageDataProvider::id).sorted().toList());
        var noLoopback = new ConnectorRegistry(List.of(new RestConnector()), List.of(ok), List.of(), false,
                new ConnectorHttp(Duration.ofMillis(500), Duration.ofMillis(800), 1000), (a, b, c) -> { });
        assertNotNull(
                noLoopback.catalogue().targets().getFirst().problem(),
                "loopback only with the test flag");
        assertTrue(noLoopback.providers().isEmpty());
    }

    @Test
    void operationIdsAreScopedByTargetAndTheOldIdOnlyAnswersWhenUnambiguous() {
        var r =
                registry(
                        List.of(
                                target("one", base, "NONE", null, null, ITEMS),
                                target("two", base, "NONE", null, null, ITEMS)),
                        List.of());
        assertNull(r.catalogue().targets().get(0).problem());
        assertNull(r.catalogue().targets().get(1).problem());
        assertEquals("one", r.operation("connector.one.items").orElseThrow().target().targetRef());
        assertEquals("two", r.operation("connector.two.items").orElseThrow().target().targetRef());
        assertTrue(
                r.operation("connector.rest.items").isEmpty(), "ambiguous old id answers nothing");
        var named = registry(List.of(target("rest", base, "NONE", null, null, ITEMS)), List.of());
        assertNotNull(
                named.catalogue().targets().getFirst().problem(),
                "a target may not be named like a connector type");
    }
}

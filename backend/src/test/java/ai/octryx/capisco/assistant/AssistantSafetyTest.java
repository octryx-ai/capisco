package ai.octryx.capisco.assistant;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import java.net.InetSocketAddress;
import java.nio.file.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class AssistantSafetyTest {
    static AssistantSettings settings(String url, String file, boolean approved, String policy) {
        return new AssistantSettings(
                true,
                url,
                "fixture-key",
                file,
                true,
                "capisco-private",
                approved,
                5,
                10,
                7,
                policy);
    }

    @Test
    void noIdentityNeverFallsBackToPrincipal() {
        SecurityContextHolder.clearContext();
        assertThrows(
                org.springframework.security.access.AccessDeniedException.class,
                () -> new AssistantIdentity(null).authentication());
    }

    @Test
    void staleRoleClaimsAndInactiveUsersAreRejected() {
        var user = new ai.octryx.capisco.user.User();
        user.setUsername("fixture");
        user.setRoles(Set.of("USER"));
        var tenants =
                new ai.octryx.capisco.tenant.TenantContextService(null, null) {
                    @Override
                    public Optional<ai.octryx.capisco.user.User> getCurrentUser() {
                        return Optional.of(user);
                    }
                };
        var identity = new AssistantIdentity(tenants);
        try {
            SecurityContextHolder.getContext()
                    .setAuthentication(
                            new org.springframework.security.authentication
                                    .TestingAuthenticationToken("fixture", null, "ROLE_ADMIN"));
            assertThrows(
                    org.springframework.security.access.AccessDeniedException.class,
                    identity::authentication);
            SecurityContextHolder.getContext()
                    .setAuthentication(
                            new org.springframework.security.authentication
                                    .TestingAuthenticationToken(
                                    "fixture", null, "ROLE_USER", "FACTOR_PASSWORD"));
            assertEquals("fixture", identity.authentication().getName());
            user.setActive(false);
            assertThrows(
                    org.springframework.security.access.AccessDeniedException.class,
                    identity::authentication);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void keyFileRotationAndNoRouteFallback() throws Exception {
        Path key = Files.createTempFile("assistant-fixture-key", "");
        Files.writeString(key, "first-fixture-key");
        List<String> headers = new ArrayList<>();
        List<String> models = new ArrayList<>();
        List<Boolean> temperatures = new ArrayList<>();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(
                "/v1/chat/completions",
                x -> {
                    headers.add(x.getRequestHeaders().getFirst("Authorization"));
                    var request = AssistantJson.read(new String(x.getRequestBody().readAllBytes()));
                    models.add(request.path("model").asText());
                    temperatures.add(request.has("temperature"));
                    byte[] body =
                            "{\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":\"fixture answer\"}}]}"
                                    .getBytes();
                    x.sendResponseHeaders(200, body.length);
                    x.getResponseBody().write(body);
                    x.close();
                });
        server.start();
        try {
            String url =
                    "http://127.0.0.1:" + server.getAddress().getPort() + "/v1/chat/completions";
            var s = settings(url, key.toString(), true, "{}");
            var gateway = new AssistantGateway(s);
            assertEquals(
                    "fixture answer",
                    gateway.complete(
                                    "default",
                                    List.of(Map.of("role", "user", "content", "hello")),
                                    List.of())
                            .path("content")
                            .asText());
            Files.writeString(key, "second-fixture-key");
            gateway.complete(
                    "default", List.of(Map.of("role", "user", "content", "hello")), List.of());
            gateway.complete(
                    "fast", List.of(Map.of("role", "user", "content", "hello")), List.of());
            assertEquals(
                    List.of(true, true, false),
                    temperatures,
                    "The fast model rejects temperature; supported models retain it");
            assertEquals(
                    List.of(
                            "Bearer first-fixture-key",
                            "Bearer second-fixture-key",
                            "Bearer second-fixture-key"),
                    headers);
            assertEquals(List.of("default", "default", "fast"), models);
            assertFalse(s.toString().contains("fixture-key"));
            assertThrows(
                    org.springframework.security.access.AccessDeniedException.class,
                    () ->
                            new AssistantGateway(settings(url, key.toString(), false, "{}"))
                                    .complete("default", List.of(), List.of()));
            assertEquals(3, headers.size(), "Unapproved route sent nothing, even the prompt");
        } finally {
            server.stop(0);
            Files.delete(key);
        }
    }

    @Test
    void parallelToolCallsIsAbsentUnlessNonemptyToolsAreSent() throws Exception {
        var requests = new ArrayList<com.fasterxml.jackson.databind.JsonNode>();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(
                "/v1/chat/completions",
                x -> {
                    requests.add(AssistantJson.read(new String(x.getRequestBody().readAllBytes())));
                    byte[] response =
                            "{\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":\"synthetic answer\"}}]}"
                                    .getBytes();
                    x.sendResponseHeaders(200, response.length);
                    x.getResponseBody().write(response);
                    x.close();
                });
        server.start();
        try {
            var gateway =
                    new AssistantGateway(
                            settings(
                                    "http://127.0.0.1:"
                                            + server.getAddress().getPort()
                                            + "/v1/chat/completions",
                                    "",
                                    true,
                                    "{}"));
            gateway.complete(
                    "default", List.of(Map.of("role", "user", "content", "synthetic")), List.of());
            gateway.complete(
                    "default",
                    List.of(Map.of("role", "user", "content", "synthetic")),
                    List.of(
                            Map.of(
                                    "type",
                                    "function",
                                    "function",
                                    Map.of(
                                            "name",
                                            "fixture",
                                            "parameters",
                                            Map.of("type", "object")))));
            assertFalse(requests.get(0).has("tools"));
            assertFalse(requests.get(0).has("parallel_tool_calls"));
            assertFalse(requests.get(0).has("tool_choice"));
            assertEquals(1, requests.get(1).path("tools").size());
            assertFalse(requests.get(1).path("parallel_tool_calls").asBoolean(true));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void gatewayErrorsAreRedactedAndNeverRetried() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        server.createContext(
                "/v1/chat/completions",
                x -> {
                    calls.incrementAndGet();
                    byte[] secret = "PRIVATE_PROVIDER_SECRET".getBytes();
                    x.sendResponseHeaders(503, secret.length);
                    x.getResponseBody().write(secret);
                    x.close();
                });
        server.start();
        try {
            var g =
                    new AssistantGateway(
                            settings(
                                    "http://127.0.0.1:"
                                            + server.getAddress().getPort()
                                            + "/v1/chat/completions",
                                    "",
                                    true,
                                    "{}"));
            var e =
                    assertThrows(
                            IllegalStateException.class,
                            () -> g.complete("default", List.of(), List.of()));
            assertEquals("assistant.gatewayUnavailable", e.getMessage());
            assertEquals(1, calls.get());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void dataPolicyRejectsInjectedRelationAndRequiresProjection() {
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        new AssistantDataPolicy(
                                settings(
                                        "http://localhost/v1/chat/completions",
                                        "",
                                        true,
                                        "{\"x\":{\"keyColumns\":[\"id\"],\"fields\":[\"id\"],\"sourceTable\":\"orders;DROP"
                                            + " TABLE orders\"}}")));
        var p =
                new AssistantDataPolicy(
                        settings(
                                "http://localhost/v1/chat/completions",
                                "",
                                true,
                                "{\"shop_orders\":{\"keyColumns\":[\"order_id\"],\"fields\":[\"order_id\"],\"sourceTable\":\"delta.demo.orders\"}}"));
        assertEquals("delta.demo.orders", p.require("shop_orders").sourceTable());
        assertEquals("Source watermark unknown", p.require("shop_orders").dataAsOf());
    }

    @Test
    void typedKeysCastParametersAndRejectInvalidDates() {
        assertEquals(
                "CAST(? AS UUID)",
                AssistantRecords.referenceParameter("00000000-0000-0000-0000-000000000001", "UUID")
                        .expression());
        assertEquals(
                "CAST(? AS DATE)",
                AssistantRecords.referenceParameter("2026-10-09", "DATE").expression());
        assertEquals(
                "CAST(? AS TIMESTAMP)",
                AssistantRecords.referenceParameter("2026-10-09T12:00:00", "TIMESTAMP")
                        .expression());
        var timestamp = java.sql.Timestamp.valueOf("2026-10-09 12:00:00.123");
        assertEquals(
                "2026-10-09T12:00:00.123",
                AssistantRecords.referenceParameter(timestamp.getTime(), "TIMESTAMP").value());
        assertEquals(
                "2026-10-09T12:00:00.123",
                AssistantRecords.referenceParameter(timestamp.toInstant().toString(), "TIMESTAMP")
                        .value());
        assertThrows(
                IllegalArgumentException.class,
                () -> AssistantRecords.referenceParameter("2026-02-30", "DATE"));
        assertThrows(
                IllegalArgumentException.class,
                () -> AssistantRecords.referenceParameter("not-a-uuid", "UUID"));
        assertThrows(
                IllegalArgumentException.class,
                () -> AssistantRecords.referenceParameter("9223372036854775808", "LONG"));
    }

    private static final String LAYOUT =
            """
{"queries":[{"name":"kpi","datasetId":"shop_orders","sql":"SELECT COUNT(*) AS order_count FROM orders"}],
 "containers":[{"id":"main","components":[{"id":"intro","type":"text","content":"Before"}]}]}
""";

    @Test
    void addsKpiUsingExistingReferenceWithoutChangingSql() {
        var input = AssistantJson.read(LAYOUT);
        var changes =
                AssistantJson.read(
                        """
[{"op":"add","containerId":"main","componentId":"ai-kpi","type":"stat","label":"Orders","queryName":"kpi","valueField":"order_count"}]
""");
        var after = AssistantPageService.applyChanges(input, changes);
        assertEquals(1, input.path("containers").get(0).path("components").size());
        assertEquals(2, after.path("containers").get(0).path("components").size());
        assertEquals(input.path("queries"), after.path("queries"));
        assertEquals(
                after,
                AssistantPageService.applyChanges(input, changes),
                "Acceptance regenerates the same candidate");
        assertEquals(
                "kpi",
                after.path("containers")
                        .get(0)
                        .path("components")
                        .get(1)
                        .path("properties")
                        .path("queryName")
                        .asText());
    }

    @Test
    void rejectsUnknownBindingsScriptsAndInjectedPresentation() {
        for (String change :
                List.of(
                        "{\"op\":\"add\",\"containerId\":\"main\",\"componentId\":\"a\",\"type\":\"stat\",\"label\""
                                + ":\"X\",\"queryName\":\"unknown\",\"valueField\":\"order_count\"}",
                        "{\"op\":\"add\",\"containerId\":\"main\",\"componentId\":\"a\",\"type\":\"customwidget\",\"label\":\"X\"}",
                        "{\"componentId\":\"intro\",\"area\":\"properties\",\"key\":\"query\",\"value\":\"SELECT"
                            + " * FROM secret\"}",
                        "{\"componentId\":\"intro\",\"area\":\"content\",\"value\":\"<script>alert(1)</script>\"}"))
            assertThrows(
                    IllegalArgumentException.class,
                    () ->
                            AssistantPageService.applyChanges(
                                    AssistantJson.read(LAYOUT),
                                    AssistantJson.read("[" + change + "]")));
        assertTrue(AssistantPageOutline.references(AssistantJson.read(LAYOUT), 99, "shop_orders"));
        assertFalse(AssistantPageOutline.references(AssistantJson.read(LAYOUT), 99, "foreign"));
    }
}

package ai.octryx.capisco.connector;

import ai.octryx.capisco.appbuilder.action.PageAction;
import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import ai.octryx.capisco.connector.ConnectorContract.*;
import ai.octryx.capisco.workflow.service.ConnectorNodeService;
import org.junit.jupiter.api.Test;
import java.nio.file.Files;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

/**
 * Connector framework + REST connector against a real HTTP stand-in: mapping, encoding,
 * origin and credential rules, rights, audit, caps and the translatable error keys.
 */
class ConnectorFrameworkTest extends ConnectorFrameworkFixture {
    @Test
    void readMapsRowsColumnsAndTypes() {
        var r = standard();
        var rows = provider(r, "connector.rest.items").read(Map.of("q", "a b&c"), 2);
        assertEquals(List.of("GET /svc/items?q=a+b%26c&fixed=yes"), calls);
        assertEquals("Bearer fixture-token-0123456789", auth.getFirst());
        assertEquals(2, rows.rows().size());
        assertTrue(rows.hasMore());
        var first = rows.rows().getFirst();
        assertEquals("a", first.get("id"));
        assertEquals(new java.math.BigDecimal("7"), first.get("n"));
        assertEquals(true, first.get("ok"));
        assertEquals("2025-10-09T08:53:20Z", first.get("at"));
        assertEquals(false, rows.rows().get(1).get("ok"));
        assertEquals("2026-10-15T10:00:00Z", rows.rows().get(1).get("at"));
        assertFalse(
                rows.description().contains("127.0.0.1"),
                "description names the target, not its origin");
    }

    @Test
    void anObjectAtTheRowsPointerIsOneRow() {
        var r =
                registry(
                        List.of(
                                target(
                                        "svc",
                                        base,
                                        "NONE",
                                        null,
                                        null,
                                        "{\"id\":\"one\",\"path\":\"/one\",\"rows\":\"/item\",\"columns\":[{\"name\":\"id\"}]}")),
                        List.of());
        assertEquals(
                List.of(Map.of("id", "z")),
                provider(r, "connector.rest.one").read(Map.of(), 5).rows());
    }

    @Test
    void optionalQueryPlaceholderIsDroppedAndPathValuesStayOneSegment() {
        var r = standard();
        provider(r, "connector.rest.items").read(Map.of(), 5);
        provider(r, "connector.rest.item").read(Map.of("key", "a/b c"), 5);
        assertEquals(List.of("GET /svc/items?fixed=yes", "GET /svc/items/a%2Fb%20c"), calls);
        assertEquals(
                "pageProvider.connector.invalidParams",
                providerError(r, "connector.rest.item", Map.of("key", "..")));
        assertEquals(
                "pageProvider.connector.invalidParams",
                providerError(r, "connector.rest.item", Map.of("key", "x;rm")));
    }

    @Test
    void capsRedirectsContentTypeAndUpstreamErrorsBecomeTranslatableKeys() {
        var r = standard();
        assertEquals(
                "pageProvider.connector.redirectRefused",
                providerError(r, "connector.rest.redirect", Map.of()));
        assertEquals(
                1,
                calls.stream().filter(c -> c.contains("redirect")).count(),
                "redirect is not followed");
        assertEquals(
                "pageProvider.connector.notJson",
                providerError(r, "connector.rest.html", Map.of()));
        assertEquals(
                "pageProvider.connector.responseTooLarge",
                providerError(r, "connector.rest.big", Map.of()));
        assertEquals(
                "pageProvider.connector.timeout",
                providerError(r, "connector.rest.slow", Map.of()));
        assertEquals(
                "pageProvider.connector.upstreamDenied",
                providerError(r, "connector.rest.denied", Map.of()));
    }

    @Test
    void readRolesApplyAndAdminMayAlways() {
        var r = standard();
        as("viewer", "VIEWER");
        assertEquals(
                "pageProvider.connector.denied",
                providerError(r, "connector.rest.items", Map.of()));
        assertTrue(calls.isEmpty(), "refused before any I/O");
        as("user", "USER");
        assertEquals(
                1, provider(r, "connector.rest.item").read(Map.of("key", "k"), 5).rows().size());
    }

    @Test
    void writeNeedsWriteRoleAndIsAuditedWithParameterNamesOnly() {
        var r = standard();
        PageAction action = r.action("connector.svc.create-ticket").orElseThrow();
        assertEquals(
                List.of("connector.svc.create-ticket"),
                r.actions().stream().map(PageAction::id).toList(),
                "only WRITE calls are actions");
        as("user", "USER");
        var denied =
                assertThrows(
                        PageProviderException.class,
                        () -> action.execute(Map.of("summary", "secret text"), 7L));
        assertEquals("pageAction.connector.denied", denied.key());
        assertTrue(calls.isEmpty());
        as("writer", "USER", "CONNECTOR_WRITER");
        var result = action.execute(Map.of("summary", "secret text"), 7L);
        assertEquals(201, result.get("status"));
        assertEquals("T-1", result.get("key"));
        assertEquals(
                "{\"fields\":{\"summary\":\"secret text\",\"origin\":\"capisco\"}}",
                bodies.getLast(),
                "absent optional field dropped");
        assertEquals(1, audit.size());
        assertTrue(
                audit.getFirst()
                        .startsWith(
                                "CONNECTOR_WRITE connector.svc.create-ticket target=svc via=page:7"
                                    + " params=[summary]"));
        assertFalse(audit.getFirst().contains("secret text"));
    }

    @Test
    void failedWriteIsAuditedToo() throws Exception {
        Files.delete(token);
        var r = standard();
        var action = r.actions().getFirst();
        var e =
                assertThrows(
                        PageProviderException.class,
                        () -> action.execute(Map.of("summary", "x"), 1L));
        assertEquals("pageAction.connector.credentialUnavailable", e.key());
        assertEquals(
                List.of(
                        "CONNECTOR_WRITE_FAILED connector.svc.create-ticket target=svc via=page:1"
                            + " params=[summary] error=credentialUnavailable"),
                audit);
        assertTrue(calls.isEmpty());
    }

    @Test
    void catalogueShowsNoOriginOrSecretFiles() throws Exception {
        String json = JSON.writeValueAsString(standard().catalogue());
        assertFalse(json.contains("127.0.0.1"));
        assertFalse(json.contains(token.toString()));
        assertTrue(json.contains("connector.svc.create-ticket"));
        assertTrue(json.contains("BEARER_FILE"));
    }

    @Test
    void workflowNodeResolvesParamsChecksTargetAndDryRunDoesNoIo() {
        var node = new ConnectorNodeService(standard());
        var dry =
                node.execute(
                        Map.of(
                                "operation",
                                "connector.rest.create-ticket",
                                "params",
                                Map.of("summary", "${input.text}")),
                        Map.of("input", Map.of("text", "hello")),
                        true);
        assertEquals(true, dry.get("dryRun"));
        assertTrue(calls.isEmpty());
        var read =
                node.execute(
                        Map.of(
                                "operation",
                                "connector.rest.item",
                                "targetRef",
                                "svc",
                                "params",
                                Map.of("key", "${input.key}"),
                                "limit",
                                5),
                        Map.of("input", Map.of("key", "k1")),
                        false);
        assertEquals(1, read.get("rowCount"));
        assertEquals(List.of("GET /svc/items/k1"), calls);
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        node.execute(
                                Map.of(
                                        "operation",
                                        "connector.rest.item",
                                        "targetRef",
                                        "other",
                                        "params",
                                        Map.of("key", "k")),
                                Map.of(),
                                false));
        var undeclared =
                assertThrows(
                        IllegalStateException.class,
                        () ->
                                node.execute(
                                        Map.of(
                                                "operation",
                                                "connector.rest.item",
                                                "params",
                                                Map.of("key", "k", "url", "http://evil")),
                                        Map.of(),
                                        false));
        assertTrue(undeclared.getMessage().startsWith("connector.invalidParams"));
        as("writer", "CONNECTOR_WRITER");
        var write =
                node.execute(
                        Map.of(
                                "operation",
                                "connector.rest.create-ticket",
                                "params",
                                Map.of("summary", "s")),
                        Map.of(),
                        false);
        assertEquals("T-1", write.get("key"));
        assertTrue(audit.getLast().contains("via=workflow"));
    }
}

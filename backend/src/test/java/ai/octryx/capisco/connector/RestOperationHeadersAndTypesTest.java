package ai.octryx.capisco.connector;

import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import ai.octryx.capisco.connector.rest.OpenApiImport;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** REST operations send declared per-call headers and keep numbers and booleans as JSON types in a body. */
class RestOperationHeadersAndTypesTest extends ConnectorFrameworkFixture {

    static final String ORDER = "{\"id\":\"order\",\"kind\":\"WRITE\",\"method\":\"POST\",\"path\":\"/tickets\","
            + "\"headers\":{\"Idempotency-Key\":\"{key}\"},"
            + "\"params\":[{\"name\":\"key\"},{\"name\":\"amount\",\"required\":true,\"type\":\"number\",\"minimum\":0.01},"
            + "{\"name\":\"count\",\"type\":\"integer\"},{\"name\":\"urgent\",\"type\":\"boolean\"},{\"name\":\"note\"}],"
            + "\"body\":{\"amount\":\"{amount}\",\"count\":\"{count}\",\"urgent\":\"{urgent}\",\"note\":\"{note}\","
            + "\"label\":\"EUR {amount}\",\"list\":[\"{count}\"]}}";

    private ConnectorRegistry registry(String... ops) {
        return registry(List.of(target("svc", base, "NONE", List.of("USER"), List.of("USER"), ops)), List.of());
    }

    @Test
    void typedParametersKeepTheirJsonTypeAndTheHeaderIsSent() throws Exception {
        as("writer", "USER");
        var action = registry(ORDER).action("connector.svc.order").orElseThrow();
        action.execute(Map.of("key", "k-1", "amount", "120.50", "count", "3", "urgent", "true", "note", "42"), 1L);
        assertEquals(List.of("POST /svc/tickets"), calls);
        assertEquals(JSON.readTree("{\"amount\":120.50,\"count\":3,\"urgent\":true,\"note\":\"42\","
                + "\"label\":\"EUR 120.50\",\"list\":[3]}"), JSON.readTree(bodies.getLast()));
        assertEquals("k-1", idempotencyKeys.getLast());
    }

    @Test
    void anEmptyOptionalHeaderAndTypedFieldAreLeftOut() throws Exception {
        as("writer", "USER");
        registry(ORDER).action("connector.svc.order").orElseThrow().execute(Map.of("amount", "5"), 1L);
        assertEquals(JSON.readTree("{\"amount\":5,\"label\":\"EUR 5\",\"list\":[\"\"]}"), JSON.readTree(bodies.getLast()));
        assertEquals("null", idempotencyKeys.getLast(), "no header without a key");
    }

    @Test
    void valuesThatBreakTheirTypeOrRangeAreRefusedBeforeAnyCall() {
        as("writer", "USER");
        var action = registry(ORDER).action("connector.svc.order").orElseThrow();
        for (var bad : List.of(Map.of("amount", "12x"), Map.of("amount", "0"), Map.of("amount", "1", "count", "1.5"),
                Map.of("amount", "1", "urgent", "yes"))) {
            var e = assertThrows(PageProviderException.class, () -> action.execute(bad, 1L), bad.toString());
            assertEquals("pageAction.connector.invalidParams", e.key(), bad.toString());
        }
        assertTrue(calls.isEmpty());
    }

    @Test
    void loginAndFramingHeadersCannotBeDeclared() {
        for (String header : List.of("Authorization", "Cookie", "Host", "Content-Type", "X Bad")) {
            String op = ORDER.replace("Idempotency-Key", header);
            assertTrue(registry(op).action("connector.svc.order").isEmpty(), header + " leaves the operation out");
        }
    }

    @Test
    void openApiImportMapsHeaderParametersAndSchemaTypesButNotLogins() {
        var preview = OpenApiImport.preview("""
                openapi: 3.0.3
                info: {title: Orders, version: "1"}
                components:
                  securitySchemes:
                    key: {type: apiKey, in: header, name: X-API-Key}
                paths:
                  /orders:
                    post:
                      operationId: createOrder
                      parameters:
                        - {name: Idempotency-Key, in: header, required: true, schema: {type: string, maxLength: 64}}
                        - {name: X-API-Key, in: header, schema: {type: string}}
                        - {name: session, in: cookie, schema: {type: string}}
                      requestBody:
                        content:
                          application/json:
                            schema:
                              type: object
                              required: [amount]
                              properties:
                                amount: {type: number, minimum: 0.01}
                                instant: {type: boolean}
                      responses: {"201": {description: created}}
                """);
        var op = preview.operations().getFirst();
        assertTrue(op.importable(), String.valueOf(op.warnings()));
        assertEquals(Map.of("Idempotency-Key", "{Idempotency_Key}"), op.operation().get("headers"));
        assertTrue(op.warnings().stream().anyMatch(w -> w.contains("X-API-Key")), String.valueOf(op.warnings()));
        assertTrue(op.warnings().stream().anyMatch(w -> w.contains("session")));
        @SuppressWarnings("unchecked") var params = (List<Map<String, Object>>) op.operation().get("params");
        var amount = params.stream().filter(p -> "amount".equals(p.get("name"))).findFirst().orElseThrow();
        assertEquals("number", amount.get("type"));
        assertEquals(0.01, amount.get("minimum"));
        var instant = params.stream().filter(p -> "instant".equals(p.get("name"))).findFirst().orElseThrow();
        assertEquals("boolean", instant.get("type"));
    }
}

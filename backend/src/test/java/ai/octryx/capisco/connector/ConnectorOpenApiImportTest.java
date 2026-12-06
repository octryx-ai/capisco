package ai.octryx.capisco.connector;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.connector.ConnectorContract.*;
import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.connector.ConnectorTarget;
import ai.octryx.capisco.connector.rest.OpenApiImport;
import ai.octryx.capisco.connector.rest.RestConnector;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.core.context.SecurityContextHolder;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;

import static ai.octryx.capisco.connector.ConnectorFrameworkFixture.as;
import static org.junit.jupiter.api.Assertions.*;

/** OpenAPI import for REST connectors and Jackson 3 binding of the connector DTOs. */
class ConnectorOpenApiImportTest {

    static final ObjectMapper JSON = new ObjectMapper();
    HttpServer server;
    String base;
    final List<String> calls = new CopyOnWriteArrayList<>();
    final List<String> auth = new CopyOnWriteArrayList<>();
    final List<String> bodies = new CopyOnWriteArrayList<>();
    final List<String> audit = new CopyOnWriteArrayList<>();
    final ConnectorPlatformFixture.FakeConnections connections = new ConnectorPlatformFixture.FakeConnections();
    ConnectorDefinitionStore store;

    static final String SPEC = """
            openapi: 3.0.3
            info: {title: Tickets, version: "2.1"}
            servers: [{url: "https://tickets.example.com/api/{v}", variables: {v: {default: v2}}}]
            paths:
              /tickets:
                get:
                  operationId: listTickets
                  summary: List tickets
                  parameters:
                    - {name: status, in: query, schema: {type: string, enum: [open, closed]}}
                    - {name: X-Trace, in: header, schema: {type: string}}
                  responses:
                    "200":
                      content:
                        application/json:
                          schema: {$ref: "#/components/schemas/TicketPage"}
                post:
                  operationId: createTicket
                  requestBody:
                    content:
                      application/json:
                        schema:
                          type: object
                          required: [title]
                          properties:
                            title: {type: string, maxLength: 120}
                            priority: {type: integer}
                            labels: {type: array, items: {type: string}}
                  responses:
                    "201":
                      content:
                        application/json:
                          schema: {$ref: "#/components/schemas/Ticket"}
              /tickets/{ticket-key}:
                parameters: [{name: ticket-key, in: path, required: true, schema: {type: string, pattern: "[A-Z]+-[0-9]+"}}]
                get:
                  summary: One ticket
                  responses:
                    "200": {content: {application/json: {schema: {$ref: "#/components/schemas/Ticket"}}}}
                delete:
                  operationId: deleteTicket
                  responses: {"204": {description: gone}}
            components:
              schemas:
                Ticket:
                  type: object
                  properties:
                    key: {type: string}
                    title: {type: string}
                    created: {type: string, format: date-time}
                    done: {type: boolean}
                    owner: {type: object, properties: {name: {type: string}, id: {type: integer}}}
                TicketPage:
                  type: object
                  properties:
                    total: {type: integer}
                    items: {type: array, items: {$ref: "#/components/schemas/Ticket"}}
            """;

    @BeforeEach
    void setUp() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::handle);
        server.start();
        base = "http://127.0.0.1:" + server.getAddress().getPort() + "/svc/api";
        var ds = new DriverManagerDataSource("jdbc:h2:mem:c61" + UUID.randomUUID()
                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "");
        store = new ConnectorDefinitionStore(new JdbcTemplate(ds));
        connections.put("spec-host", "http://127.0.0.1:" + server.getAddress().getPort(), AuthMode.BEARER, null, null, "spec-token", true);
        as("admin", "ADMIN", "USER");
    }

    @AfterEach
    void tearDown() {
        server.stop(0);
        SecurityContextHolder.clearContext();
    }

    void handle(HttpExchange ex) throws java.io.IOException {
        String path = ex.getRequestURI().getRawPath();
        String query = ex.getRequestURI().getRawQuery();
        String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        calls.add(ex.getRequestMethod() + " " + path + (query == null ? "" : "?" + query));
        auth.add(String.valueOf(ex.getRequestHeaders().getFirst("Authorization")));
        if (!body.isEmpty()) bodies.add(body);
        if (path.equals("/specs/tickets.yaml")) {
            reply(ex, 200, "application/yaml", SPEC);
            return;
        }
        reply(ex, 404, "application/json", "{}");
    }

    static void reply(HttpExchange ex, int status, String type, String body) throws java.io.IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", type);
        ex.sendResponseHeaders(status, bytes.length);
        ex.getResponseBody().write(bytes);
        ex.close();
    }

    ConnectorRegistry registry() {
        return new ConnectorRegistry(List.of(new RestConnector()), List.of(), List.of(), ConnectorPolicy.open(true),
                new ConnectorHttp(Duration.ofMillis(500), Duration.ofMillis(2000), 100_000),
                (action, id, details) -> audit.add(action + " " + id + " " + details), store, connections);
    }

    ConnectorAdminService admin(ConnectorRegistry r) {
        return new ConnectorAdminService(store, r, (action, id, details) -> audit.add(action + " " + id + " " + details));
    }

    // ------------------------------------------------------------------ OpenAPI import

    @Test
    @DisplayName("OpenAPI: GET becomes READ with rows and columns, writes get a body template, the server path is the prefix")
    void openApiProposals() {
        var preview = OpenApiImport.preview(SPEC);
        assertEquals("Tickets", preview.title());
        assertEquals("/api/v2", preview.basePath());
        var byId = new LinkedHashMap<String, OpenApiImport.Proposal>();
        preview.operations().forEach(p -> byId.put(p.id(), p));
        assertEquals(List.of("list-tickets", "create-ticket", "get-tickets-ticket-key", "delete-ticket"), List.copyOf(byId.keySet()));

        var list = byId.get("list-tickets");
        assertTrue(list.importable(), String.valueOf(list.warnings()));
        assertEquals("READ", list.kind());
        assertEquals("/api/v2/tickets", list.operation().get("path"));
        assertEquals("/items", list.operation().get("rows"));
        assertEquals(Map.of("status", "{status}"), list.operation().get("query"));
        @SuppressWarnings("unchecked") var columns = (List<Map<String, Object>>) list.operation().get("columns");
        assertEquals(List.of("key", "title", "created", "done", "owner_name", "owner_id"), columns.stream().map(c -> c.get("name")).toList());
        assertEquals("timestamp", columns.get(2).get("type"));
        assertEquals("bool", columns.get(3).get("type"));
        assertEquals("/owner/id", columns.get(5).get("pointer"));
        @SuppressWarnings("unchecked") var params = (List<Map<String, Object>>) list.operation().get("params");
        assertEquals(List.of("open", "closed"), params.getFirst().get("options"));
        assertEquals(Map.of("X-Trace", "{X_Trace}"), list.operation().get("headers"), "a plain header is sent per call");

        var one = byId.get("get-tickets-ticket-key");
        assertTrue(one.importable(), String.valueOf(one.warnings()));
        assertEquals("/api/v2/tickets/{ticket_key}", one.path(), "spec name with a dash becomes a valid parameter name");
        assertEquals("", one.operation().get("rows"), "an object answer is one row");

        var create = byId.get("create-ticket");
        assertTrue(create.importable(), String.valueOf(create.warnings()));
        assertEquals(Map.of("title", "{title}", "priority", "{priority}"), create.operation().get("body"));
        assertTrue(create.warnings().stream().anyMatch(w -> w.contains("labels")));
        assertEquals(Map.of("key", "/key", "title", "/title", "created", "/created", "done", "/done"), create.operation().get("result"));

        // Every importable proposal is accepted by the REST connector as it is.
        preview.operations().stream().filter(OpenApiImport.Proposal::importable)
                .forEach(p -> assertDoesNotThrow(() -> new RestConnector().operations(target(p.operation()))));
    }

    @Test
    @DisplayName("OpenAPI: refusals - not OpenAPI 3, invalid text, too large; unknown remote refs are not followed")
    void openApiRefusals() {
        assertEquals("openapiUnsupported", assertThrows(ConnectorException.class,
                () -> OpenApiImport.preview("swagger: \"2.0\"\npaths: {}")).code());
        assertEquals("openapiInvalid", assertThrows(ConnectorException.class, () -> OpenApiImport.preview("{ not: [json")).code());
        assertEquals("openapiEmpty", assertThrows(ConnectorException.class, () -> OpenApiImport.preview(" ")).code());
        assertEquals("openapiTooLarge", assertThrows(ConnectorException.class,
                () -> OpenApiImport.preview("openapi: 3.0.0\n#" + "x".repeat(OpenApiImport.MAX_SPEC_BYTES))).code());
        var remote = OpenApiImport.preview("{\"openapi\":\"3.1.0\",\"paths\":{\"/a\":{\"get\":{\"responses\":{\"200\":{\"content\":"
                + "{\"application/json\":{\"schema\":{\"$ref\":\"https://evil.example/s.json\"}}}}}}}}}");
        assertFalse(remote.operations().getFirst().importable(), "no columns from a remote schema");
        var nested = OpenApiImport.preview("{\"openapi\":\"3.0.0\",\"paths\":{\"/items\":{\"get\":{\"responses\":{\"200\":{\"content\":"
                + "{\"application/json\":{\"schema\":{\"type\":\"object\",\"properties\":{\"total\":{\"type\":\"integer\"},\"data\":{\"type\":\"object\","
                + "\"properties\":{\"items\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"key\":{\"type\":\"string\"}}}}}}}}}}}}}}}}");
        assertEquals("/data/items", nested.operations().getFirst().operation().get("rows"), "rows one level deep");
        assertTrue(remote.warnings().stream().anyMatch(w -> w.contains("External reference")));
    }

    @Test
    @DisplayName("OpenAPI: loaded through a service connection with its login and the policy; audited without the document")
    void openApiThroughServiceConnection() {
        var admin = admin(registry());
        var preview = admin.openApi(null, "spec-host", "/specs/tickets.yaml", "admin");
        assertEquals(4, preview.operations().size());
        assertEquals("Bearer spec-token", auth.getLast());
        assertTrue(audit.getLast().startsWith("CONNECTOR_OPENAPI_PREVIEW openapi source=service connection spec-host path /specs/tickets.yaml operations=4"));
        assertEquals("invalidPath", assertThrows(ConnectorException.class, () -> admin.openApi(null, "spec-host", "/../etc", "admin")).code());
        assertEquals("serviceConnectionMissing", assertThrows(ConnectorException.class, () -> admin.openApi(null, "nope", "/x", "admin")).code());
        var internal = new ConnectorRegistry(List.of(new RestConnector()), List.of(), List.of(),
                new ConnectorPolicy(false, false, List.of(), List.of(), List.of(), false),
                new ConnectorHttp(Duration.ofMillis(500), Duration.ofMillis(2000), 100_000), (a, b, c) -> { }, store, connections);
        assertEquals("policyDenied", assertThrows(ConnectorException.class,
                () -> admin(internal).openApi(null, "spec-host", "/specs/tickets.yaml", "admin")).code(), "loopback is not allowed without the test flag");
    }

    static ConnectorTarget target(Map<String, Object> operation) {
        var config = new TargetConfig("t", "rest", "T", "TEST", "http://127.0.0.1", "NONE", List.of(), List.of(),
                List.of(operation));
        return new ResolvedTarget(config, java.net.URI.create("http://127.0.0.1"), null, null);
    }

    // ------------------------------------------------------------------ Jackson 3 (Spring Boot 4 HTTP layer)

    @Test
    @DisplayName("New HTTP DTOs bind with the Jackson 3 the HTTP layer uses")
    void dtosBindWithJackson3() {
        var mapper = tools.jackson.databind.json.JsonMapper.builder().build();
        var request = mapper.readValue("{\"spec\":\"openapi: 3.0.0\",\"serviceConnection\":null,\"specPath\":null}",
                ConnectorController.OpenApiRequest.class);
        assertEquals("openapi: 3.0.0", request.spec());
        String preview = mapper.writeValueAsString(OpenApiImport.preview(SPEC));
        assertTrue(preview.contains("\"rows\":\"/items\"") && preview.contains("\"importable\":true"), preview);
        String catalogue = mapper.writeValueAsString(registry().catalogue());
        assertTrue(catalogue.contains("\"connectors\""), catalogue);
        var definition = new DefinitionRequest("rest", "Tickets", "spec-host",
                List.of(new LinkedHashMap<String, Object>(Map.of("id", "list"))), List.of("USER"), List.of(), true, 0L);
        var roundTrip = mapper.readValue(mapper.writeValueAsString(definition), DefinitionRequest.class);
        assertEquals("list", roundTrip.operations().getFirst().get("id"));
    }
}

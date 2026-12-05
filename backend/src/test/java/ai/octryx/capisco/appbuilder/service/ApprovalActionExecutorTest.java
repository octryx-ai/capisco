package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.connector.ConnectorHttp;
import ai.octryx.capisco.connector.ConnectorPolicy;
import ai.octryx.capisco.connector.OutboundHttp;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetWriteService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Approved actions: HTTP goes through the egress policy without the approver's token; templates add no keys. */
class ApprovalActionExecutorTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private final ConnectorHttp http = new ConnectorHttp(Duration.ofSeconds(1), Duration.ofSeconds(3), 10_000);
    private final List<String> authorizations = new CopyOnWriteArrayList<>();
    private HttpServer server;
    private Map<String, Object> writtenValues;
    private Map<String, Object> writtenWhere;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            authorizations.add(String.valueOf(ex.getRequestHeaders().getFirst("Authorization")));
            byte[] body = "internal-secret-detail".getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(ex.getRequestURI().getPath().startsWith("/fail") ? 500 : 200, body.length);
            ex.getResponseBody().write(body);
            ex.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private ApprovalActionExecutor executor(boolean loopback) {
        var writes = new DatasetWriteService(null, null, null, null) {
            @Override
            public Map<String, Object> write(Long datasetId, String operation, String table,
                                             Map<String, Object> values, Map<String, Object> where) {
                writtenValues = values;
                writtenWhere = where;
                return Map.of("ok", true);
            }
        };
        return new ApprovalActionExecutor(null, null, writes, null,
                new OutboundHttp(ConnectorPolicy.open(loopback), http));
    }

    private static JsonNode button(String json) throws Exception {
        return MAPPER.readTree(json);
    }

    private String local(String path) {
        return "http://127.0.0.1:" + server.getAddress().getPort() + path;
    }

    @Test
    void metadataAddressIsRefused() throws Exception {
        var e = assertThrows(IllegalStateException.class, () -> executor(true).execute(
                button("{\"actionType\":\"http\",\"httpUrl\":\"http://169.254.169.254/latest/meta-data/\"}"),
                Map.of(), Map.of(), null));
        assertTrue(e.getMessage().contains("refused"), e.getMessage());
    }

    @Test
    void loopbackIsRefusedOutsideTests() throws Exception {
        assertThrows(IllegalStateException.class, () -> executor(false).execute(
                button("{\"actionType\":\"http\",\"httpUrl\":\"" + local("/api/users") + "\"}"), Map.of(), Map.of(), null));
        assertTrue(authorizations.isEmpty(), "no request may reach the loopback server");
    }

    @Test
    void relativeBackendPathIsRefusedSoNoTokenIsForwarded() throws Exception {
        var e = assertThrows(IllegalArgumentException.class, () -> executor(true).execute(
                button("{\"actionType\":\"http\",\"httpMethod\":\"POST\",\"httpUrl\":\"/api/users/1/roles\"}"),
                Map.of(), Map.of(), null));
        assertTrue(e.getMessage().contains("absolute"), e.getMessage());
        assertTrue(authorizations.isEmpty());
    }

    @Test
    void allowedCallCarriesNoAuthorizationHeader() throws Exception {
        Map<String, Object> out = executor(true).execute(
                button("{\"actionType\":\"http\",\"httpUrl\":\"" + local("/ok?id=${id}") + "\"}"), Map.of("id", 7), Map.of(), null);
        assertEquals(200, out.get("httpStatus"));
        assertEquals(List.of("null"), authorizations);
    }

    @Test
    void failedCallReportsStatusButNotTheAnswerBody() throws Exception {
        var e = assertThrows(IllegalStateException.class, () -> executor(true).execute(
                button("{\"actionType\":\"http\",\"httpUrl\":\"" + local("/fail") + "\"}"), Map.of(), Map.of(), null));
        assertTrue(e.getMessage().contains("500"), e.getMessage());
        assertFalse(e.getMessage().contains("internal-secret-detail"), e.getMessage());
    }

    @Test
    void injectedQuotesCannotAddColumnsToADatasetWrite() throws Exception {
        executor(true).execute(button("""
                {"actionType":"write","writeDatasetId":3,"writeTable":"items",
                 "writeValuesTemplate":"{\\"note\\":\\"${input.note}\\",\\"size\\":${input.size}}",
                 "writeWhereTemplate":"{\\"id\\":${id}}"}"""),
                Map.of("id", 5), Map.of("note", "x\",\"other_col\":\"y", "size", "1, \"owner\": \"me\""), null);
        assertEquals(List.of("note", "size"), List.copyOf(writtenValues.keySet()));
        assertEquals("x\",\"other_col\":\"y", writtenValues.get("note"));
        assertEquals("1, \"owner\": \"me\"", writtenValues.get("size"));
        assertEquals(Map.of("id", 5), writtenWhere);
    }

    @Test
    void placeholderInTheHostIsRefused() throws Exception {
        for (String template : List.of("https://${input.host}/api", "https://api.${id}.example.com/x",
                "${input.base}/api", "https://user:${input.pw}@example.com/")) {
            var e = assertThrows(IllegalArgumentException.class,
                    () -> ActionTemplate.url(template, Map.of("id", "evil.test"), Map.of("host", "169.254.169.254")));
            assertTrue(e.getMessage().contains("host"), e.getMessage());
        }
        assertEquals("https://example.com/items/a%2Fb?q=x+y#c",
                ActionTemplate.url("https://example.com/items/${id}?q=${input.q}#${input.f}",
                        Map.of("id", "a/b"), Map.of("q", "x y", "f", "c")));
    }

    @Test
    void templateValuesKeepTheirJsonType() throws Exception {
        String json = ActionTemplate.json("{\"n\":${n},\"b\":${b},\"z\":${z},\"s\":\"${s}\"}",
                Map.of("n", "12.5", "b", true, "s", "a\\b"), Map.of());
        Map<?, ?> parsed = MAPPER.readValue(json, Map.class);
        assertEquals(12.5, parsed.get("n"));
        assertEquals(true, parsed.get("b"));
        assertNull(parsed.get("z"));
        assertEquals("a\\b", parsed.get("s"));
    }

    @Test
    void unknownActionTypeIsReportedInEnglish() {
        var e = assertThrows(IllegalArgumentException.class,
                () -> executor(true).execute(button("{\"actionType\":\"ftp\"}"), Map.of(), Map.of(), null));
        assertEquals("Unknown actionType: ftp", e.getMessage());
    }
}

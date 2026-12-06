package ai.octryx.capisco.connector;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import ai.octryx.capisco.connector.ConnectorContract.*;
import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.connector.rest.RestConnector;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;
import static org.junit.jupiter.api.Assertions.*;

/** Shared setup of the ConnectorFrameworkTest and ConnectorTargetOriginTest tests. */
abstract class ConnectorFrameworkFixture {
    static final ObjectMapper JSON = new ObjectMapper();

    HttpServer server;

    String base;

    final List<String> calls = new CopyOnWriteArrayList<>();

    final List<String> auth = new CopyOnWriteArrayList<>();

    final List<String> bodies = new CopyOnWriteArrayList<>();

    final List<String> idempotencyKeys = new CopyOnWriteArrayList<>();

    final List<String> audit = new CopyOnWriteArrayList<>();

    Path token;

    @BeforeEach
    void setUp() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::handle);
        server.setExecutor(java.util.concurrent.Executors.newCachedThreadPool());
        server.start();
        base = "http://127.0.0.1:" + server.getAddress().getPort() + "/svc";
        token = Files.createTempFile("connector-token", "");
        Files.writeString(token, "fixture-token-0123456789\n");
        as("admin", "ADMIN");
    }

    @AfterEach
    void tearDown() {
        server.stop(0);
        SecurityContextHolder.clearContext();
    }

    static void as(String user, String... roles) {
        var auths = Arrays.stream(roles).map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList();
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(user, "n/a", auths));
    }

    void handle(HttpExchange ex) throws java.io.IOException {
        String path = ex.getRequestURI().getRawPath();
        String query = ex.getRequestURI().getRawQuery();
        calls.add(ex.getRequestMethod() + " " + path + (query == null ? "" : "?" + query));
        auth.add(String.valueOf(ex.getRequestHeaders().getFirst("Authorization")));
        bodies.add(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
        idempotencyKeys.add(String.valueOf(ex.getRequestHeaders().getFirst("Idempotency-Key")));
        int status = 200;
        String type = "application/json";
        String body;
        switch (path) {
            case "/svc/items" ->
                    body =
                            "{\"data\":{\"items\":[{\"id\":\"a\",\"n\":\"7\",\"ok\":true,\"at\":1760000000000},"
                                + "{\"id\":\"b\",\"n\":3.5,\"ok\":\"false\",\"at\":\"2026-10-15T10:00:00Z\"},{\"id\":\"c\"}]}}";
            case "/svc/redirect" -> {
                status = 302;
                ex.getResponseHeaders().add("Location", "http://127.0.0.1:1/elsewhere");
                body = "";
            }
            case "/svc/html" -> { type = "text/html"; body = "<html></html>"; }
            case "/svc/big" -> body = "{\"items\":[\"" + "x".repeat(5000) + "\"]}";
            case "/svc/slow" -> {
                try { Thread.sleep(1500); } catch (InterruptedException ignored) { }
                body = "{\"items\":[]}";
            }
            case "/svc/denied" -> { status = 403; body = "{}"; }
            case "/svc/one" -> body = "{\"item\":{\"id\":\"z\"}}";
            case "/svc/tickets" -> { status = 201; body = "{\"ticket\":{\"key\":\"T-1\"}}"; }
            default -> {
                if (path.startsWith("/svc/items/")) body = "{\"items\":[{\"id\":\"one\"}]}";
                else { status = 404; body = "{}"; }
            }
        }
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", type);
        ex.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
        if (bytes.length > 0) ex.getResponseBody().write(bytes);
        ex.close();
    }

    /** An operation declaration as the plain JSON values a target carries. */
    @SuppressWarnings("unchecked")
    static Map<String, Object> map(String json) {
        return JSON.convertValue(node(json), Map.class);
    }

    static JsonNode node(String json) {
        try {
            return JSON.readTree(json);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static final String ITEMS =
            "{\"id\":\"items\",\"kind\":\"READ\",\"label\":\"Items\",\"path\":\"/items\","
                + "\"query\":{\"q\":\"{q}\",\"fixed\":\"yes\"},\"params\":[{\"name\":\"q\",\"maxLength\":20}],"
                + "\"rows\":\"/data/items\",\"columns\":[{\"name\":\"id\",\"type\":\"string\"},{\"name\":\"n\",\"type\":\"number\"},"
                + "{\"name\":\"ok\",\"type\":\"bool\"},{\"name\":\"at\",\"type\":\"timestamp\"}]}";

    static final String ITEM =
            "{\"id\":\"item\",\"path\":\"/items/{key}\",\"params\":[{\"name\":\"key\",\"required\":true,\"pattern\":\"[A-Za-z0-9"
                + " /._-]{1,40}\"}],\"rows\":\"/items\",\"columns\":[{\"name\":\"id\"}]}";

    static final String TICKET =
            "{\"id\":\"create-ticket\",\"kind\":\"WRITE\",\"method\":\"POST\",\"path\":\"/tickets\","
                + "\"params\":[{\"name\":\"summary\",\"required\":true},{\"name\":\"note\"}],"
                + "\"body\":{\"fields\":{\"summary\":\"{summary}\",\"note\":\"{note}\",\"origin\":\"capisco\"}},\"result\":{\"key\":\"/ticket/key\"}}";

    static String read(String id, String path) {
        return "{\"id\":\""
                + id
                + "\",\"path\":\""
                + path
                + "\",\"rows\":\"/items\",\"columns\":[{\"name\":\"v\",\"pointer\":\"\"}]}";
    }

    ConnectorRegistry registry(List<TargetConfig> targets, List<CredentialConfig> creds) {
        return new ConnectorRegistry(List.of(new RestConnector()), targets, creds, true,
                new ConnectorHttp(Duration.ofMillis(500), Duration.ofMillis(800), 1000),
                (action, id, details) -> audit.add(action + " " + id + " " + details));
    }

    TargetConfig target(String ref, String url, String cred, List<String> read, List<String> write, String... ops) {
        return new TargetConfig(ref, "rest", "Target " + ref, "TEST", url, cred, read, write,
                Arrays.stream(ops).map(ConnectorFrameworkFixture::map).toList());
    }

    ConnectorRegistry standard() {
        return registry(
                List.of(
                        target(
                                "svc",
                                base,
                                "svc-token",
                                List.of("USER"),
                                List.of("CONNECTOR_WRITER"),
                                ITEMS,
                                ITEM,
                                TICKET,
                                read("redirect", "/redirect"),
                                read("html", "/html"),
                                read("big", "/big"),
                                read("slow", "/slow"),
                                read("denied", "/denied"))),
                List.of(
                        new CredentialConfig(
                                "svc-token",
                                AuthMode.BEARER_FILE,
                                token.toString(),
                                null,
                                null,
                                null,
                                null)));
    }

    PageDataProvider provider(ConnectorRegistry r, String id) {
        return r.provider(id).orElseThrow();
    }

    String providerError(ConnectorRegistry r, String id, Map<String, String> params) {
        var e = assertThrows(PageProviderException.class, () -> provider(r, id).read(params, 10));
        return e.key();
    }
}

package ai.octryx.capisco.connector;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.connector.ConnectorContract.*;
import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.connector.rest.RestConnector;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.core.context.SecurityContextHolder;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import static ai.octryx.capisco.connector.ConnectorFrameworkFixture.as;
import static org.junit.jupiter.api.Assertions.*;

/** Shared setup of the ConnectorPlatformTest and ConnectorPlatformPolicyTest tests. */
abstract class ConnectorPlatformFixture {
    static final ObjectMapper JSON = new ObjectMapper();

    HttpServer server;

    String base;

    final List<String> calls = new CopyOnWriteArrayList<>();

    final List<String> auth = new CopyOnWriteArrayList<>();

    final List<String> audit = new CopyOnWriteArrayList<>();

    final FakeConnections connections = new FakeConnections();

    ConnectorDefinitionStore store;

    /** Service connections as a map; the fingerprint changes with every edit. */
    static final class FakeConnections implements ConnectorServiceConnections {
        final Map<String, Connection> byName = new ConcurrentHashMap<>();
        final Map<String, String> secrets = new ConcurrentHashMap<>();
        final AtomicInteger version = new AtomicInteger();

        void put(String name, String url, AuthMode mode, String header, String user, String secret, boolean active) {
            if (secret != null) secrets.put(name, secret);
            byName.put(name, new Connection(name, url, mode, header, user, 5000, active, () -> secrets.get(name)));
            version.incrementAndGet();
        }

        @Override public Optional<Connection> find(String name) { return Optional.ofNullable(name == null ? null : byName.get(name)); }
        @Override public String fingerprint() { return String.valueOf(version.get()); }
    }

    @BeforeEach
    void setUp() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::handle);
        server.start();
        base = "http://127.0.0.1:" + server.getAddress().getPort() + "/api";
        var ds = new DriverManagerDataSource("jdbc:h2:mem:conn" + UUID.randomUUID()
                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "");
        store = new ConnectorDefinitionStore(new JdbcTemplate(ds));
        connections.put("tickets-api", base, AuthMode.BEARER, null, null, "s3cr3t-token-1", true);
        as("admin", "ADMIN");
    }

    @AfterEach
    void tearDown() {
        server.stop(0);
        SecurityContextHolder.clearContext();
    }

    void handle(HttpExchange ex) throws java.io.IOException {
        String path = ex.getRequestURI().getRawPath();
        calls.add(ex.getRequestMethod() + " " + path);
        auth.add(
                ex.getRequestHeaders().getFirst("Authorization")
                        + "|"
                        + ex.getRequestHeaders().getFirst("X-Api-Key"));
        String body =
                path.endsWith("/tickets")
                        ? "{\"items\":[{\"key\":\"T-1\",\"title\":\"First\"},{\"key\":\"T-2\",\"title\":\"Second\"}]}"
                        : "{}";
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", "application/json");
        ex.sendResponseHeaders(200, bytes.length);
        ex.getResponseBody().write(bytes);
        ex.close();
    }

    @SuppressWarnings("unchecked")
    static java.util.Map<String, Object> op(String json) {
        return new com.fasterxml.jackson.databind.ObjectMapper().convertValue(node(json), java.util.Map.class);
    }

    static JsonNode node(String json) {
        return ConnectorFrameworkFixture.node(json);
    }

    static final String TICKETS =
            "{\"id\":\"tickets\",\"label\":\"Tickets\",\"path\":\"/tickets\",\"rows\":\"/items\","
                    + "\"columns\":[{\"name\":\"key\"},{\"name\":\"title\"}]}";

    ConnectorRegistry registry(ConnectorPolicy policy) {
        var r =
                new ConnectorRegistry(
                        List.of(new RestConnector()),
                        List.of(),
                        List.of(),
                        policy,
                        new ConnectorHttp(Duration.ofMillis(500), Duration.ofMillis(2000), 100_000),
                        (action, id, details) -> audit.add(action + " " + id + " " + details),
                        store,
                        connections);
        return r;
    }

    ConnectorAdminService admin(ConnectorRegistry r) {
        return new ConnectorAdminService(
                store, r, (action, id, details) -> audit.add(action + " " + id + " " + details));
    }

    static DefinitionRequest request(String connection, List<String> readRoles, long expected, String... ops) {
        return new DefinitionRequest(
                "rest",
                "Tickets",
                connection,
                Arrays.stream(ops).map(ConnectorPlatformFixture::op).toList(),
                readRoles,
                List.of(),
                true,
                expected);
    }

    String errorCode(Runnable r) {
        return assertThrows(ConnectorException.class, r::run).code();
    }
}

package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.connector.ConnectorHttp;
import ai.octryx.capisco.connector.ConnectorPolicy;
import ai.octryx.capisco.connector.ConnectorRegistry;
import ai.octryx.capisco.datamanagement.serviceconnection.ServiceConnection;
import ai.octryx.capisco.datamanagement.serviceconnection.ServiceConnectionRepository;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.util.ReflectionUtils;

import java.lang.reflect.Proxy;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The HTTP node goes through the installation's egress policy and never hands a connection secret to another host. */
class HttpServiceClientSsrfTest {

    private HttpServer api;
    private HttpServer other;
    private final List<String> apiHits = new CopyOnWriteArrayList<>();
    private final List<String> otherHits = new CopyOnWriteArrayList<>();

    @BeforeEach
    void start() throws Exception {
        api = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        api.createContext("/", ex -> {
            String path = ex.getRequestURI().getRawPath();
            String query = ex.getRequestURI().getRawQuery();
            apiHits.add(path + (query == null ? "" : "?" + query) + " auth=" + ex.getRequestHeaders().getFirst("Authorization"));
            if (path.endsWith("/redirect")) {
                ex.getResponseHeaders().add("Location", "http://127.0.0.1:" + api.getAddress().getPort() + "/secret");
                ex.sendResponseHeaders(302, -1);
            } else if (path.endsWith("/big")) {
                ex.sendResponseHeaders(200, 3_000_000);
                byte[] chunk = new byte[10_000];
                java.util.Arrays.fill(chunk, (byte) 'a');
                try (var out = ex.getResponseBody()) {
                    for (int i = 0; i < 300; i++) out.write(chunk);
                } catch (java.io.IOException closedByClient) {
                    // the client stopped reading
                }
            } else {
                byte[] body = "{\"ok\":true}".getBytes(StandardCharsets.UTF_8);
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(200, body.length);
                ex.getResponseBody().write(body);
            }
            ex.close();
        });
        api.start();
        other = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        other.createContext("/", ex -> {
            otherHits.add(ex.getRequestURI() + " auth=" + ex.getRequestHeaders().getFirst("Authorization"));
            ex.sendResponseHeaders(200, -1);
            ex.close();
        });
        other.start();
    }

    @AfterEach
    void stop() {
        api.stop(0);
        other.stop(0);
    }

    private HttpServiceClient client(boolean loopback) {
        HttpServiceClient c = new HttpServiceClient();
        ServiceConnection crm = new ServiceConnection();
        crm.setName("crm");
        crm.setBaseUrl("http://127.0.0.1:" + api.getAddress().getPort() + "/api");
        crm.setAuthMode(ServiceConnection.AuthMode.BEARER);
        crm.setSecret("s3cr3t");
        ServiceConnectionRepository repo = (ServiceConnectionRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{ServiceConnectionRepository.class},
                (p, m, a) -> m.getName().equals("findByName") ? Optional.of(crm).filter(x -> x.getName().equals(a[0])) : null);
        var policy = ConnectorPolicy.parse("", loopback);
        var http = new ConnectorHttp(Duration.ofMillis(1000), Duration.ofMillis(3000), 100_000);
        setIfPresent(c, "connectorRegistry", new ConnectorRegistry(List.of(), List.of(), List.of(), policy, http,
                (a, b, d) -> { }, null, null));
        setIfPresent(c, "objectMapper", new ObjectMapper());
        setIfPresent(c, "connections", repo);
        setIfPresent(c, "variables", new EnvironmentVariableService(null));
        return c;
    }

    private static void setIfPresent(Object target, String name, Object value) {
        var field = ReflectionUtils.findField(target.getClass(), name);
        if (field == null) return;
        field.setAccessible(true);
        ReflectionUtils.setField(field, target, value);
    }

    private String apiUrl(String path) {
        return "http://127.0.0.1:" + api.getAddress().getPort() + path;
    }

    @Test
    void loopbackTargetIsRefusedByThePolicy() {
        var r = client(false).executeRequest(Map.of("url", apiUrl("/internal/admin")), Map.of());
        assertFalse(r.isSuccess(), "reached: " + r.getData());
        assertTrue(apiHits.isEmpty(), "request left: " + apiHits);
    }

    @Test
    void metadataAddressIsRefusedWithoutConnecting() {
        var r = assertTimeoutPreemptively(Duration.ofSeconds(5), () -> client(false).executeRequest(
                Map.of("url", "http://169.254.169.254/latest/meta-data/iam/security-credentials/"), Map.of()));
        assertFalse(r.isSuccess());
    }

    @Test
    void redirectsAreNotFollowed() {
        var r = client(true).executeRequest(Map.of("url", apiUrl("/redirect")), Map.of());
        assertEquals(302, r.getStatusCode());
        assertTrue(apiHits.stream().noneMatch(h -> h.startsWith("/secret")), "redirect followed: " + apiHits);
    }

    @Test
    void oversizedAnswerIsCut() {
        var r = assertTimeoutPreemptively(Duration.ofSeconds(10), () -> client(true).executeRequest(
                Map.of("url", apiUrl("/big")), Map.of()));
        assertFalse(r.isSuccess(), "3 MB accepted with a 100 kB limit");
    }

    @Test
    void absoluteUrlNeverReceivesTheConnectionSecret() {
        String port = String.valueOf(other.getAddress().getPort());
        for (String url : List.of("http://127.0.0.1:" + port + "/steal", "//127.0.0.1:" + port + "/steal",
                "HTTP://127.0.0.1:" + port + "/steal")) {
            var r = client(true).executeRequest(Map.of("connection", "crm", "url", url), Map.of());
            assertFalse(r.isSuccess(), url);
        }
        assertTrue(otherHits.isEmpty(), "the secret went to another host: " + otherHits);
    }

    @Test
    void flowValuesAreEncodedIntoTheUrl() {
        var r = client(true).executeRequest(Map.of("connection", "crm", "url", "/users/${id}",
                "queryParams", Map.of("q", "${id}")), Map.of("id", "../admin?x=1#f"));
        assertTrue(r.isSuccess(), String.valueOf(r.getErrorMessage()));
        assertEquals(List.of("/api/users/..%2Fadmin%3Fx%3D1%23f?q=..%2Fadmin%3Fx%3D1%23f auth=Bearer s3cr3t"), apiHits);
    }
}

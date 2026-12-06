package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.connector.ConnectorContract.TargetConfig;
import ai.octryx.capisco.connector.ConnectorHttp;
import ai.octryx.capisco.connector.ConnectorRegistry;
import ai.octryx.capisco.connector.rest.RestConnector;
import ai.octryx.capisco.workflow.service.ConnectorNodeService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** A run's summary counts writes to connected systems, and its result carries the response node's answer. */
class WorkflowConnectorSummaryTest extends WorkflowExecutionFixture {

    private HttpServer server;

    @AfterEach
    void stopServer() {
        if (server != null) server.stop(0);
        SecurityContextHolder.clearContext();
    }

    @SuppressWarnings("unchecked")
    @Test
    void aConnectorWriteIsCountedAndTheResponseIsReturned() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            byte[] body = "{\"ticket\":{\"key\":\"T-1\"}}".getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(201, body.length);
            ex.getResponseBody().write(body);
            ex.close();
        });
        server.start();
        String op = "{\"id\":\"create-ticket\",\"kind\":\"WRITE\",\"method\":\"POST\",\"path\":\"/tickets\","
                + "\"params\":[{\"name\":\"summary\"}],\"body\":{\"summary\":\"{summary}\"},\"result\":{\"key\":\"/ticket/key\"}}";
        var target = new TargetConfig("svc", "rest", "Target", "TEST", "http://127.0.0.1:" + server.getAddress().getPort(),
                "NONE", List.of("USER"), List.of("USER"), List.of(new ObjectMapper().readValue(op, Map.class)));
        var registry = new ConnectorRegistry(List.of(new RestConnector()), List.of(target), List.of(), true,
                new ConnectorHttp(Duration.ofMillis(500), Duration.ofMillis(800), 1000), (a, id, d) -> { });
        engine.setConnectorNodeService(new ConnectorNodeService(registry));
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("tester", "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_USER"))));

        var nodes = List.of(node("s1", "startNode", null),
                nodeWithConfig("w1", "connectorNode", Map.of("operation", "connector.svc.create-ticket",
                        "params", Map.of("summary", "Hello"))),
                nodeWithConfig("r1", "responseNode", Map.of("responseTemplate", Map.of("message", "Ticket ${w1.key} created"))));
        var result = engine.execute(nodes, List.of(edge("s1", "w1", null), edge("w1", "r1", null)), new HashMap<>(),
                defaultContext());

        var summary = (Map<String, Object>) result.get("summary");
        assertEquals(1L, summary.get("connectorWrites"), String.valueOf(summary));
        assertEquals("success", summary.get("level"));
        assertTrue(String.valueOf(summary.get("message")).contains("1 write(s) to connected systems"), String.valueOf(summary));
        assertEquals(Map.of("message", "Ticket T-1 created"), result.get("response"));
    }
}

package ai.octryx.capisco.connector;

import ai.octryx.capisco.connector.ConnectorContract.TargetConfig;
import ai.octryx.capisco.moduleapi.connector.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** An operation learns who it acts for from the host, never from a parameter. */
class ConnectorCallerTest {

    private final List<ConnectorCall> calls = new ArrayList<>();

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private ConnectorOperation op(String id, OperationKind kind) {
        return new ConnectorOperation() {
            @Override public String id() { return id; }
            @Override public OperationKind kind() { return kind; }
            @Override public String label() { return id; }
            @Override public List<ConnectorParam> params() { return List.of(new ConnectorParam("user", false, "User", null, 64)); }
            @Override public List<ConnectorColumn> columns() { return List.of(); }
            @Override public ConnectorRows read(ConnectorCall call) { calls.add(call); return new ConnectorRows(List.of(), false, ""); }
            @Override public Map<String, Object> write(ConnectorCall call) { calls.add(call); return Map.of(); }
        };
    }

    private ConnectorRegistry registry() {
        Connector connector = new Connector() {
            @Override public String id() { return "probe"; }
            @Override public String label() { return "Probe"; }
            @Override public Set<AuthMode> authModes() { return Set.of(AuthMode.NONE); }
            @Override public List<ConnectorOperation> operations(ConnectorTarget t) { return List.of(op("look", OperationKind.READ), op("act", OperationKind.WRITE)); }
        };
        var target = new TargetConfig("svc", "probe", "Service", "TEST", "http://127.0.0.1:9", null,
                List.of("USER"), List.of("USER"), List.of());
        return new ConnectorRegistry(List.of(new ModuleConnectors.FixedId("probe", connector)), List.of(target), List.of(), true,
                new ConnectorHttp(Duration.ofSeconds(1), Duration.ofSeconds(1), 1 << 16), (a, id, d) -> { });
    }

    @Test
    void readsAndWritesCarryTheSignedInUserNotTheParameter() {
        var registry = registry();
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("ana", "x", "ROLE_USER"));
        registry.read("connector.svc.look", Map.of("user", "bo"), 10, "page");
        registry.write("connector.svc.act", Map.of("user", "bo"), "page");
        assertEquals(List.of("ana", "ana"), calls.stream().map(ConnectorCall::caller).toList());
        assertEquals("bo", calls.get(1).params().get("user"), "the parameter stays what it is; only caller is trusted");
        assertFalse(calls.get(0).host());
    }

    @Test
    void trustedHostReadsHaveNoCaller() {
        var registry = registry();
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("ana", "x", "ROLE_USER"));
        registry.readTrusted("connector.svc.look", Map.of(), 10);
        assertNull(calls.get(0).caller());
    }
}

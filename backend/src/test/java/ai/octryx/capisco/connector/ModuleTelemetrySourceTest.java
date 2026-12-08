package ai.octryx.capisco.connector;

import ai.octryx.capisco.connector.ConnectorContract.TargetConfig;
import ai.octryx.capisco.moduleapi.connector.*;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryConnector;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryReader;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryShape;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Duration;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** A module connector that is also a telemetry source stays one behind the core's id wrapper. */
class ModuleTelemetrySourceTest {

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    static final class Source implements Connector, TelemetryConnector {
        @Override public String id() { return "logstore"; }
        @Override public String label() { return "Log store"; }
        @Override public Set<AuthMode> authModes() { return Set.of(AuthMode.NONE); }

        @Override
        public List<ConnectorOperation> operations(ConnectorTarget target) {
            return List.of(new ConnectorOperation() {
                @Override public String id() { return "labels"; }
                @Override public OperationKind kind() { return OperationKind.READ; }
                @Override public String label() { return "Labels"; }
                @Override public String description() { return ""; }
                @Override public List<ConnectorParam> params() { return List.of(); }
                @Override public List<ConnectorColumn> columns() { return List.of(); }
                @Override public ConnectorRows read(ConnectorCall call) { return new ConnectorRows(List.of(), false, ""); }
            });
        }

        @Override
        public TelemetryReader telemetry(ConnectorTarget target) {
            return () -> Set.of(TelemetryShape.LOGS);
        }
    }

    @Test
    void theRegistryHandsOutTheReaderOfAWrappedModuleConnector() {
        var wrapped = new ModuleConnectors.FixedId("logstore", new Source());
        assertSame(Source.class, ModuleConnectors.unwrap(wrapped).getClass());
        var target = new TargetConfig("shop-logs", "logstore", "Shop logs", "TEST", "http://127.0.0.1:9", null,
                List.of("OPERATIONS"), List.of(), List.of());
        var registry = new ConnectorRegistry(List.of(wrapped), List.of(target), List.of(), true,
                new ConnectorHttp(Duration.ofSeconds(1), Duration.ofSeconds(1), 1 << 16), (a, id, d) -> { });

        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("ops", "x", "ROLE_OPERATIONS"));
        assertEquals(Set.of(TelemetryShape.LOGS), registry.telemetry("shop-logs").orElseThrow().shapes());

        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("other", "x", "ROLE_USER"));
        assertThrows(ConnectorException.class, () -> registry.telemetry("shop-logs"), "the target's read role is required");
    }
}

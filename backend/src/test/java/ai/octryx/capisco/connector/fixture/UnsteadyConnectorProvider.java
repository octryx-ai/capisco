package ai.octryx.capisco.connector.fixture;

import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.moduleapi.connector.Connector;
import ai.octryx.capisco.moduleapi.connector.ConnectorHost;
import ai.octryx.capisco.moduleapi.connector.ConnectorOperation;
import ai.octryx.capisco.moduleapi.connector.ConnectorProvider;
import ai.octryx.capisco.moduleapi.connector.ConnectorTarget;

import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Test-only: a connector whose id() throws, one whose id() answers differently on every call, and a sound one -
 * the first is left out, the second is held to its first answer, and none of them stops the host.
 */
public class UnsteadyConnectorProvider implements ConnectorProvider {

    @Override
    public List<Connector> connectors(ConnectorHost host) {
        AtomicInteger calls = new AtomicInteger();
        return List.of(
                connector(() -> { throw new IllegalStateException("no id on purpose"); }),
                connector(() -> calls.getAndIncrement() == 0 ? "shifty" : "Shifty-" + calls.get()),
                connector(() -> "steady"));
    }

    private static Connector connector(java.util.function.Supplier<String> id) {
        return new Connector() {
            @Override public String id() { return id.get(); }
            @Override public String label() { return "Unsteady"; }
            @Override public Set<AuthMode> authModes() { return Set.of(AuthMode.NONE); }
            @Override public List<ConnectorOperation> operations(ConnectorTarget target) { return List.of(); }
        };
    }
}

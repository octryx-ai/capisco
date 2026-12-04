package ai.octryx.capisco.connector.fixture;

import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.moduleapi.connector.Connector;
import ai.octryx.capisco.moduleapi.connector.ConnectorHost;
import ai.octryx.capisco.moduleapi.connector.ConnectorOperation;
import ai.octryx.capisco.moduleapi.connector.ConnectorProvider;
import ai.octryx.capisco.moduleapi.connector.ConnectorTarget;

import java.util.List;
import java.util.Set;

/** Test-only: connectors whose ids are taken by the core ({@code rest}) or invalid - each must be left out. */
public class ClashingConnectorProvider implements ConnectorProvider {

    @Override
    public List<Connector> connectors(ConnectorHost host) {
        return List.of(named("rest"), named("Not-Valid"));
    }

    static Connector named(String id) {
        return new Connector() {
            @Override public String id() { return id; }
            @Override public String label() { return id; }
            @Override public Set<AuthMode> authModes() { return Set.of(AuthMode.NONE); }
            @Override public List<ConnectorOperation> operations(ConnectorTarget target) { return List.of(); }
        };
    }
}

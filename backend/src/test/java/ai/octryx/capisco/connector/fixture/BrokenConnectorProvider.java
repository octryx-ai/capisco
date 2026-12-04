package ai.octryx.capisco.connector.fixture;

import ai.octryx.capisco.moduleapi.connector.Connector;
import ai.octryx.capisco.moduleapi.connector.ConnectorHost;
import ai.octryx.capisco.moduleapi.connector.ConnectorProvider;

import java.util.List;

/** Test-only: a module whose provider fails - it must be left out without stopping the host. */
public class BrokenConnectorProvider implements ConnectorProvider {

    @Override
    public List<Connector> connectors(ConnectorHost host) {
        throw new IllegalStateException("this module is broken on purpose");
    }
}

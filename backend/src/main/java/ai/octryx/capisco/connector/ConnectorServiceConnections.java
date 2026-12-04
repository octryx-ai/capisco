package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.AuthMode;

import java.util.Optional;
import java.util.function.Supplier;

/**
 * The platform's service connections as the connector registry sees them: address, login
 * mode and a secret supplier - the secret itself is fetched only inside an HTTP call.
 */
public interface ConnectorServiceConnections {

    record Connection(String name, String baseUrl, AuthMode mode, String headerName,
                      String username, Integer timeoutMs, boolean active, Supplier<String> secret) {}

    Optional<Connection> find(String name);

    /** Changes whenever a service connection changes - part of the registry's reload check. */
    String fingerprint();
}

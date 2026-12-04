package ai.octryx.capisco.moduleapi;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Supplier;

/**
 * The host's service connections, offered to modules by name so a module never stores addresses or credentials.
 * Optional for a host; the secret is resolved only when the header supplier is called.
 */
public interface ModuleServiceConnections {

    /** The names an operator may choose from, sorted; never addresses or secrets. */
    List<String> names();

    /** One connection by name; empty when unknown. */
    Optional<Endpoint> find(String name);

    /**
     * @param name        the connection's name
     * @param baseUrl     scheme, host and optional fixed path prefix
     * @param timeoutMs   the operator's timeout for one call
     * @param active      an inactive connection must not be called
     * @param authHeaders the headers carrying the credential, resolved on call
     */
    record Endpoint(String name, String baseUrl, int timeoutMs, boolean active,
                    Supplier<Map<String, String>> authHeaders) {

        @Override
        public String toString() {
            // Never the headers: they hold the secret.
            return "Endpoint[" + name + " " + baseUrl + "]";
        }
    }
}

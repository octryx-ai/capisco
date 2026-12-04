package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.AuthMode;

import ai.octryx.capisco.moduleapi.ModuleServiceConnections;
import ai.octryx.capisco.datamanagement.serviceconnection.ServiceConnection;
import ai.octryx.capisco.datamanagement.serviceconnection.ServiceConnectionRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Supplier;

/**
 * The host's service connections, handed to modules by name. A module (a module asks an external
 * runtime for its catalog) stores only the connection's name.
 */
@Component
public class ModuleServiceConnectionsAdapter implements ModuleServiceConnections {

    /** Same default as the service connection entity. */
    static final int DEFAULT_TIMEOUT_MS = 30_000;

    private final ConnectorServiceConnections connections;
    private final Supplier<List<String>> allNames;

    @Autowired
    public ModuleServiceConnectionsAdapter(ConnectorServiceConnections connections,
                                           ServiceConnectionRepository repository) {
        this(connections, () -> repository.findAll().stream().map(ServiceConnection::getName).toList());
    }

    ModuleServiceConnectionsAdapter(ConnectorServiceConnections connections, Supplier<List<String>> allNames) {
        this.connections = connections;
        this.allNames = allNames;
    }

    @Override
    public List<String> names() {
        return allNames.get().stream()
                .filter(Objects::nonNull)
                .filter(n -> !n.isBlank())
                .distinct()
                .sorted()
                .toList();
    }

    @Override
    public Optional<Endpoint> find(String name) {
        return connections.find(name).map(c -> new Endpoint(
                c.name(),
                c.baseUrl(),
                c.timeoutMs() == null || c.timeoutMs() <= 0 ? DEFAULT_TIMEOUT_MS : c.timeoutMs(),
                c.active(),
                () -> headers(c)));
    }

    /**
     * The credential as headers. An auth mode that needs a secret but has none yields no
     * header: the remote answers 401, which the module reports in words, rather than the
     * host sending "Bearer null".
     */
    static Map<String, String> headers(ConnectorServiceConnections.Connection c) {
        AuthMode mode = c.mode() == null ? AuthMode.NONE : c.mode();
        if (mode == AuthMode.NONE) return Map.of();
        String secret = c.secret() == null ? null : c.secret().get();
        if (secret == null || secret.isEmpty()) return Map.of();
        return switch (mode) {
            case BEARER -> Map.of("Authorization", "Bearer " + secret);
            case HEADER -> c.headerName() == null || c.headerName().isBlank()
                    ? Map.of()
                    : Map.of(c.headerName().trim(), secret);
            case BASIC -> Map.of("Authorization", "Basic " + Base64.getEncoder().encodeToString(
                    ((c.username() == null ? "" : c.username()) + ":" + secret).getBytes(StandardCharsets.UTF_8)));
            // File-based modes belong to connector definitions, never to a service connection.
            default -> Map.of();
        };
    }
}

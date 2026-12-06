package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.AuthMode;

import ai.octryx.capisco.datamanagement.serviceconnection.ServiceConnection;
import ai.octryx.capisco.datamanagement.serviceconnection.ServiceConnectionRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.Optional;

/** Service connections from the platform table; the secret is decrypted only when a call needs it. */
@Component
public class PlatformServiceConnections implements ConnectorServiceConnections {

    private final ServiceConnectionRepository repository;
    private final JdbcTemplate jdbc;

    public PlatformServiceConnections(ServiceConnectionRepository repository, JdbcTemplate jdbc) {
        this.repository = repository;
        this.jdbc = jdbc;
    }

    /** Resolves ${NAME} in address, login and secret, as the HTTP node does; absent only in hand-built tests. */
    private ai.octryx.capisco.environment.EnvironmentVariableService variables;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setVariables(ai.octryx.capisco.environment.EnvironmentVariableService variables) {
        this.variables = variables;
    }

    @Override
    public Optional<Connection> find(String name) {
        if (name == null || name.isBlank()) return Optional.empty();
        return repository.findByName(name).map(c -> new Connection(c.getName(), resolve(c.getBaseUrl()),
                mode(c.getAuthMode()), resolve(c.getHeaderName()), resolve(c.getUsername()), c.getTimeoutMs(),
                c.isActive(), () -> repository.findByName(name).map(ServiceConnection::getSecret).map(this::resolve)
                        .orElse(null)));
    }

    private String resolve(String text) {
        return variables == null ? text : variables.resolve(text);
    }

    @Override
    public String fingerprint() {
        try {
            // Variables count too: a changed ${NAME} value changes where a connector calls.
            return jdbc.query("SELECT count(*), max(updated_at) FROM service_connection",
                    rs -> { rs.next(); return rs.getLong(1) + ":" + rs.getTimestamp(2); })
                    + "|" + jdbc.query("SELECT count(*), max(updated_at) FROM environment_variable",
                    rs -> { rs.next(); return rs.getLong(1) + ":" + rs.getTimestamp(2); });
        } catch (Exception e) {
            return "";
        }
    }

    static AuthMode mode(ServiceConnection.AuthMode mode) {
        if (mode == null) return AuthMode.NONE;
        return switch (mode) {
            case NONE -> AuthMode.NONE;
            case HEADER -> AuthMode.HEADER;
            case BEARER -> AuthMode.BEARER;
            case BASIC -> AuthMode.BASIC;
        };
    }
}

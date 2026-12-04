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

    @Override
    public Optional<Connection> find(String name) {
        if (name == null || name.isBlank()) return Optional.empty();
        return repository.findByName(name).map(c -> new Connection(c.getName(), c.getBaseUrl(), mode(c.getAuthMode()),
                c.getHeaderName(), c.getUsername(), c.getTimeoutMs(), c.isActive(),
                () -> repository.findByName(name).map(ServiceConnection::getSecret).orElse(null)));
    }

    @Override
    public String fingerprint() {
        try {
            return jdbc.query("SELECT count(*), max(updated_at) FROM service_connection",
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

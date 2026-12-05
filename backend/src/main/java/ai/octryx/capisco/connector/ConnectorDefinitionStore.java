package ai.octryx.capisco.connector;


import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.connector.ConnectorContract.Definition;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Connectors registered in the platform - one row per target, in the Capisco application database.
 * Address and login are NOT stored here: a row names its service connection.
 */
@Component
public class ConnectorDefinitionStore {

    private static final ObjectMapper JSON = new ObjectMapper();
    final JdbcTemplate jdbc;
    private volatile boolean ready;

    public ConnectorDefinitionStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Creates the table while the application starts, so it exists before readiness is reported (see StartupGate) and
     * no read inside another transaction creates it. A failure leaves it to the first use.
     */
    @EventListener(ApplicationReadyEvent.class)
    public void createTable() {
        try {
            ensure();
        } catch (RuntimeException e) {
            LoggerFactory.getLogger(ConnectorDefinitionStore.class)
                    .warn("The connector table could not be created at startup;"
                            + " it will be retried on first use: {}", e.getMessage());
        }
    }

    void ensure() {
        if (ready) return;
        synchronized (this) {
            if (ready) return;
            jdbc.execute("""
                CREATE TABLE IF NOT EXISTS connector_definition (
                    target_ref         varchar(63)  PRIMARY KEY,
                    uuid               varchar(36)  NOT NULL UNIQUE,
                    connector          varchar(31)  NOT NULL,
                    label              varchar(200) NOT NULL,
                    service_connection varchar(255) NOT NULL,
                    operations_json    text         NOT NULL,
                    read_roles         text         NOT NULL,
                    write_roles        text         NOT NULL,
                    active             boolean      NOT NULL,
                    revision           bigint       NOT NULL,
                    updated_by         varchar(255) NOT NULL,
                    updated_at         timestamp    NOT NULL
                )""");
            ready = true;
        }
    }

    public List<Definition> all() {
        ensure();
        return jdbc.query("SELECT * FROM connector_definition ORDER BY target_ref", this::row);
    }

    public Optional<Definition> find(String targetRef) {
        ensure();
        return jdbc.query("SELECT * FROM connector_definition WHERE target_ref = ?", this::row, targetRef).stream().findFirst();
    }

    /** Cheap "did anything change?" - compared before a registry rebuild, also across pods. */
    public String fingerprint() {
        ensure();
        return jdbc.query("SELECT count(*), coalesce(sum(revision), 0), max(updated_at) FROM connector_definition",
                rs -> {
                    rs.next();
                    return rs.getLong(1) + ":" + rs.getLong(2) + ":" + rs.getTimestamp(3);
                });
    }

    /**
     * Inserts (expected 0) or updates (expected = current revision) and returns the new row.
     * Returns empty when the revision did not match - someone else saved in between.
     */
    public Optional<Definition> save(Definition d, long expectedRevision) {
        ensure();
        String ops = write(d.operations());
        String read = write(d.readRoles());
        String writeRoles = write(d.writeRoles());
        var now = Timestamp.from(Instant.now());
        int n;
        if (expectedRevision == 0) {
            if (find(d.targetRef()).isPresent()) return Optional.empty();
            n = jdbc.update("""
                INSERT INTO connector_definition (target_ref, uuid, connector, label, service_connection,
                    operations_json, read_roles, write_roles, active, revision, updated_by, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)""",
                    d.targetRef(), d.uuid(), d.connector(), d.label(), d.serviceConnection(), ops, read,
                    writeRoles, d.active(), d.updatedBy(), now);
        } else {
            n = jdbc.update("""
                UPDATE connector_definition SET connector = ?, label = ?, service_connection = ?,
                    operations_json = ?, read_roles = ?, write_roles = ?, active = ?, revision = revision + 1,
                    updated_by = ?, updated_at = ?
                WHERE target_ref = ? AND revision = ?""",
                    d.connector(), d.label(), d.serviceConnection(), ops, read, writeRoles, d.active(),
                    d.updatedBy(), now, d.targetRef(), expectedRevision);
        }
        return n == 1 ? find(d.targetRef()) : Optional.empty();
    }

    /** Removes a registration (the service connection stays); false when the revision is stale. */
    public boolean delete(String targetRef, long expectedRevision) {
        ensure();
        return jdbc.update("DELETE FROM connector_definition WHERE target_ref = ? AND revision = ?", targetRef, expectedRevision) == 1;
    }

    private Definition row(ResultSet rs, int n) throws SQLException {
        Timestamp at = rs.getTimestamp("updated_at");
        return new Definition(rs.getString("target_ref"), rs.getString("uuid"), rs.getString("connector"),
                rs.getString("label"), rs.getString("service_connection"),
                read(rs.getString("operations_json"), new TypeReference<List<Map<String, Object>>>() {}),
                read(rs.getString("read_roles"), new TypeReference<List<String>>() {}),
                read(rs.getString("write_roles"), new TypeReference<List<String>>() {}),
                rs.getBoolean("active"), rs.getLong("revision"), rs.getString("updated_by"),
                at == null ? null : at.toInstant().toString());
    }

    private static String write(Object value) {
        try {
            return JSON.writeValueAsString(value == null ? List.of() : value);
        } catch (Exception e) {
            throw new IllegalStateException("Connector definition could not be written");
        }
    }

    private static <T> T read(String json, TypeReference<T> type) {
        try {
            return JSON.readValue(json == null || json.isBlank() ? "[]" : json, type);
        } catch (Exception e) {
            return JSON.convertValue(List.of(), type);
        }
    }
}

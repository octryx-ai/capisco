package ai.octryx.capisco.workspace;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Stores and reads the report of the one-time ownership migration. */
@Component
public class OwnershipMigrationReport {

    private static final ObjectMapper JSON = new ObjectMapper();
    private final JdbcTemplate jdbc;

    public OwnershipMigrationReport(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public boolean done() {
        Integer runs = jdbc.queryForObject("SELECT count(*) FROM workspace_migration_runs", Integer.class);
        return runs != null && runs > 0;
    }

    public void save(Map<String, Object> report) {
        try {
            jdbc.update("INSERT INTO workspace_migration_runs (ran_at, report) VALUES (?, ?)",
                    Timestamp.valueOf(LocalDateTime.now()), JSON.writeValueAsString(report));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException("Migration report not written", e);
        }
    }

    /** The latest report; {@code ran: false} when the migration never ran here. */
    @SuppressWarnings("unchecked")
    public Map<String, Object> latest() {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT ran_at, report FROM workspace_migration_runs ORDER BY id DESC");
        Map<String, Object> out = new LinkedHashMap<>();
        if (rows.isEmpty()) {
            out.put("ran", false);
            return out;
        }
        try {
            out.putAll(JSON.readValue(String.valueOf(rows.get(0).get("report")), Map.class));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            out.put("unreadable", true);
        }
        out.put("ran", true);
        out.put("ranAt", String.valueOf(rows.get(0).get("ran_at")));
        return out;
    }
}

package ai.octryx.capisco.workspace.ownership;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Component;

import java.sql.PreparedStatement;
import java.util.*;

/**
 * Copies table rows column by column, so a copy keeps every field without naming them. A copied row gets a new id
 * and, where the table has one, a new uuid.
 */
@Component
public class RowCopier {

    private final JdbcTemplate jdbc;

    public RowCopier(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** Copies one row by id and returns the new id. */
    public long copy(String table, long id, Map<String, Object> overrides) {
        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM " + table + " WHERE id = ?", id);
        return insert(table, row, overrides);
    }

    /** Copies every child row of a parent; returns old id -> new id. */
    public Map<Long, Long> copyChildren(String table, String parentColumn, long oldParent, long newParent,
                                        Map<String, Object> overrides) {
        Map<Long, Long> ids = new LinkedHashMap<>();
        for (Map<String, Object> row : jdbc.queryForList("SELECT * FROM " + table + " WHERE " + parentColumn
                + " = ? ORDER BY id", oldParent)) {
            Map<String, Object> values = new HashMap<>(overrides);
            values.put(parentColumn, newParent);
            ids.put(((Number) row.get("id")).longValue(), insert(table, row, values));
        }
        return ids;
    }

    /** Copies the rows of a link table without an id column. */
    public void copyLinks(String table, String parentColumn, long oldParent, long newParent) {
        for (Map<String, Object> row : jdbc.queryForList("SELECT * FROM " + table + " WHERE " + parentColumn
                + " = ?", oldParent)) {
            Map<String, Object> values = new LinkedHashMap<>(row);
            values.put(parentColumn, newParent);
            List<String> columns = new ArrayList<>(values.keySet());
            jdbc.update("INSERT INTO " + table + " (" + String.join(", ", columns) + ") VALUES ("
                    + String.join(", ", Collections.nCopies(columns.size(), "?")) + ")", values.values().toArray());
        }
    }

    private long insert(String table, Map<String, Object> row, Map<String, Object> overrides) {
        Map<String, Object> values = new LinkedHashMap<>();
        row.forEach((column, value) -> {
            String name = column.toLowerCase(Locale.ROOT);
            if (!name.equals("id")) values.put(name, value);
        });
        if (values.containsKey("uuid")) values.put("uuid", UUID.randomUUID().toString());
        overrides.forEach((column, value) -> values.put(column.toLowerCase(Locale.ROOT), value));
        List<String> columns = new ArrayList<>(values.keySet());
        String sql = "INSERT INTO " + table + " (" + String.join(", ", columns) + ") VALUES ("
                + String.join(", ", Collections.nCopies(columns.size(), "?")) + ")";
        KeyHolder keys = new GeneratedKeyHolder();
        jdbc.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(sql, new String[]{"id"});
            for (int i = 0; i < columns.size(); i++) ps.setObject(i + 1, values.get(columns.get(i)));
            return ps;
        }, keys);
        Object key = keys.getKeys() == null ? null : keys.getKeys().entrySet().stream()
                .filter(e -> e.getKey().equalsIgnoreCase("id")).map(Map.Entry::getValue).findFirst().orElse(null);
        return ((Number) Objects.requireNonNull(key, "no id generated for " + table)).longValue();
    }
}

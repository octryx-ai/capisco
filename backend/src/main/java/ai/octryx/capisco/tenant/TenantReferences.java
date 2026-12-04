package ai.octryx.capisco.tenant;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** What still points at a tenant, and would therefore stop it being deleted. */
@Service
public class TenantReferences {

    private static final String FOREIGN_KEYS = """
            SELECT source.relname AS table_name, attribute.attname AS column_name
            FROM pg_constraint constraint_
            JOIN pg_class source ON source.oid = constraint_.conrelid
            JOIN pg_class target ON target.oid = constraint_.confrelid
            JOIN pg_attribute attribute
              ON attribute.attrelid = constraint_.conrelid
             AND attribute.attnum = constraint_.conkey[1]
            WHERE constraint_.contype = 'f'
              AND target.relname = 'tenants'
              AND source.relname NOT IN ('tenants', 'tenant_property_values')
            ORDER BY source.relname
            """;

    private final JdbcTemplate jdbc;

    public TenantReferences(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * @return how many rows of each table still name this tenant, in table
     *         order; empty when nothing does
     */
    public Map<String, Integer> blocking(long tenantId) {
        Map<String, Integer> blockers = new LinkedHashMap<>();
        List<Map<String, Object>> foreignKeys = jdbc.queryForList(FOREIGN_KEYS);
        for (Map<String, Object> foreignKey : foreignKeys) {
            String table = (String) foreignKey.get("table_name");
            String column = (String) foreignKey.get("column_name");
            if (!isIdentifier(table) || !isIdentifier(column)) {
                // Names come from the catalogue, not from a request; a name
                // that cannot be one is a reason to stop, not to quote.
                throw new IllegalStateException("Unexpected identifier in the schema: " + table);
            }
            Integer count = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM \"" + table + "\" WHERE \"" + column + "\" = ?",
                    Integer.class, tenantId);
            if (count != null && count > 0) {
                blockers.put(table, count);
            }
        }
        return blockers;
    }

    private static boolean isIdentifier(String name) {
        return name != null && name.matches("[a-z_][a-z0-9_]{0,62}");
    }
}

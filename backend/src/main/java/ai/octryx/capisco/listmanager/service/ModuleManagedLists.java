package ai.octryx.capisco.listmanager.service;

import ai.octryx.capisco.moduleapi.ManagedLists;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/**
 * Bridge host -&gt; modules: List Management lists for "field is in list" rules. Which lists a tenant has: the lists it
 * or a tenant above it defines, and those released to it in List Management.
 */
@Service
public class ModuleManagedLists implements ManagedLists {

    private final JdbcTemplate jdbc;

    public ModuleManagedLists(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<ManagedList> availableTo(long platformTenantId) {
        // A list defined by a tenant above counts too: shared lists are
        // defined once at the root and every tenant keeps its own entries in
        // them - the entries, not the definition, are per tenant.
        return jdbc.query("""
                WITH RECURSIVE above(id) AS (
                    SELECT CAST(? AS BIGINT)
                    UNION
                    SELECT t.parent_id FROM tenants t JOIN above ON t.id = above.id WHERE t.parent_id IS NOT NULL)
                SELECT d.id, d.name, d.unique_identifier, d.status,
                       (SELECT count(*) FROM listmanager_list_entries e
                         WHERE e.list_definition_id = d.id AND e.status = 'ACTIVE') AS entries
                  FROM listmanager_list_definitions d
                 WHERE d.status = 'ACTIVE'
                   AND (d.tenant_id IN (SELECT id FROM above)
                        OR EXISTS (SELECT 1 FROM listmanager_list_availability a
                                    WHERE a.list_definition_id = d.id AND a.tenant_id = ?))
                   AND EXISTS (SELECT 1 FROM listmanager_column_definitions c
                                WHERE c.list_definition_id = d.id AND lower(c.column_name) = ?)
                 ORDER BY lower(d.name), d.id
                """, (rs, n) -> new ManagedList(rs.getLong("id"), rs.getString("name"),
                        rs.getString("unique_identifier"), "ACTIVE".equals(rs.getString("status")),
                        rs.getInt("entries")),
                platformTenantId, platformTenantId, KEY_COLUMN);
    }

    @Override
    public Optional<ManagedList> byId(long listId) {
        return jdbc.query("""
                SELECT d.id, d.name, d.unique_identifier, d.status,
                       (SELECT count(*) FROM listmanager_list_entries e
                         WHERE e.list_definition_id = d.id AND e.status = 'ACTIVE') AS entries
                  FROM listmanager_list_definitions d WHERE d.id = ?
                """, (rs, n) -> new ManagedList(rs.getLong("id"), rs.getString("name"),
                        rs.getString("unique_identifier"), "ACTIVE".equals(rs.getString("status")),
                        rs.getInt("entries")), listId).stream().findFirst();
    }

    @Override
    public List<String> activeKeys(long listId, long platformTenantId, LocalDate day) {
        Date on = Date.valueOf(day);
        return jdbc.queryForList("""
                SELECT DISTINCT trim(v.value) AS member
                  FROM listmanager_list_entries e
                  JOIN listmanager_list_definitions d ON d.id = e.list_definition_id
                  JOIN listmanager_entry_values v ON v.entry_id = e.id
                  JOIN listmanager_column_definitions c
                    ON c.id = v.column_definition_id AND lower(c.column_name) = ?
                  JOIN tenants t ON t.id = e.tenant_id
                 WHERE d.id = ? AND d.status = 'ACTIVE' AND e.status = 'ACTIVE'
                   AND (e.from_date IS NULL OR e.from_date <= ?)
                   AND (e.to_date IS NULL OR e.to_date >= ?)
                   AND (e.tenant_id = ? OR d.tenant_specific = false OR t.parent_id IS NULL)
                   AND v.value IS NOT NULL AND trim(v.value) <> ''
                 ORDER BY 1
                """, String.class, KEY_COLUMN, listId, on, on, platformTenantId);
    }
}

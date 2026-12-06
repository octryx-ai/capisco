package ai.octryx.capisco.workspace.ownership;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Reads and writes who owns a built object and which workspaces a Global object is assigned to. Kind-generic over
 * plain tables, so the same rules serve the services, the staging import and the migration.
 */
@Service
public class WorkspaceOwnership {

    /** Owner of an object: a workspace id, or null for Global. */
    public record Owner(Long workspaceId) {
        public static final Owner GLOBAL = new Owner(null);
        public boolean global() { return workspaceId == null; }
    }

    private final JdbcTemplate jdbc;

    public WorkspaceOwnership(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** The owner, or empty when the object does not exist. */
    public Optional<Owner> ownerOf(OwnedKind kind, String ref) {
        if (ref == null) return Optional.empty();
        if (!kind.ownable()) {
            Integer n = jdbc.queryForObject("SELECT count(*) FROM " + kind.table() + " WHERE "
                    + kind.keyColumn() + " = ?", Integer.class, key(kind, ref));
            return n != null && n > 0 ? Optional.of(Owner.GLOBAL) : Optional.empty();
        }
        List<Long> rows = jdbc.query("SELECT workspace_id FROM " + kind.table() + " WHERE id = ?",
                (rs, i) -> (Long) rs.getObject(1, Long.class), key(kind, ref));
        return rows.isEmpty() ? Optional.empty() : Optional.of(new Owner(rows.get(0)));
    }

    public void setOwner(OwnedKind kind, long id, Long workspaceId) {
        if (!kind.ownable()) throw new IllegalArgumentException(kind.label() + " objects are always Global");
        jdbc.update("UPDATE " + kind.table() + " SET workspace_id = ? WHERE id = ?", workspaceId, id);
    }

    /** True when an object of {@code owner} may be used from {@code workspaceId} (null = an unplaced application). */
    public boolean usableIn(OwnedKind kind, String ref, Owner owner, Long workspaceId) {
        if (!owner.global()) return Objects.equals(owner.workspaceId(), workspaceId);
        return workspaceId == null || assignedTo(kind, ref).contains(workspaceId);
    }

    public Set<Long> assignedTo(OwnedKind kind, String ref) {
        return new TreeSet<>(jdbc.queryForList("SELECT workspace_id FROM workspace_global_assignments "
                + "WHERE object_kind = ? AND object_ref = ?", Long.class, kind.name(), ref));
    }

    /** Refs of the objects of {@code kind} assigned to a workspace. */
    public Set<String> assignedIn(OwnedKind kind, long workspaceId) {
        return new TreeSet<>(jdbc.queryForList("SELECT object_ref FROM workspace_global_assignments "
                + "WHERE object_kind = ? AND workspace_id = ?", String.class, kind.name(), workspaceId));
    }

    /** @return true when the assignment is new. */
    public boolean assign(OwnedKind kind, String ref, long workspaceId, String user) {
        if (assignedTo(kind, ref).contains(workspaceId)) return false;
        jdbc.update("INSERT INTO workspace_global_assignments (object_kind, object_ref, workspace_id, assigned_by, "
                + "assigned_at) VALUES (?, ?, ?, ?, ?)", kind.name(), ref, workspaceId, user,
                Timestamp.valueOf(LocalDateTime.now()));
        return true;
    }

    public boolean unassign(OwnedKind kind, String ref, long workspaceId) {
        return jdbc.update("DELETE FROM workspace_global_assignments WHERE object_kind = ? AND object_ref = ? "
                + "AND workspace_id = ?", kind.name(), ref, workspaceId) > 0;
    }

    public void dropAssignments(OwnedKind kind, String ref) {
        jdbc.update("DELETE FROM workspace_global_assignments WHERE object_kind = ? AND object_ref = ?",
                kind.name(), ref);
    }

    /** The workspace that owns an application, or null when no workspace lists it. */
    public Long workspaceOfApplication(Long applicationId) {
        if (applicationId == null) return null;
        List<Long> ids = jdbc.queryForList("SELECT workspace_id FROM workspace_applications WHERE application_id = ? "
                + "ORDER BY workspace_id", Long.class, applicationId);
        return ids.isEmpty() ? null : ids.get(0);
    }

    /** The workspace a page belongs to through its application, or null. */
    public Long workspaceOfPage(Long pageId) {
        if (pageId == null) return null;
        List<Long> apps = jdbc.query("SELECT application_id FROM appbuilder_page WHERE id = ?",
                (rs, i) -> (Long) rs.getObject(1, Long.class), pageId);
        return apps.isEmpty() ? null : workspaceOfApplication(apps.get(0));
    }

    /** True when another object of the same owner already carries this name (case-insensitive for workflows). */
    public boolean nameTaken(OwnedKind kind, String name, Long workspaceId, Long exceptId) {
        if (name == null) return false;
        String compare = kind == OwnedKind.WORKFLOW ? "lower(name) = lower(?)" : "name = ?";
        String owner = workspaceId == null ? "workspace_id IS NULL" : "workspace_id = " + workspaceId;
        String live = kind == OwnedKind.MAPPING_LIST ? " AND is_active = true" : "";
        Integer n = jdbc.queryForObject("SELECT count(*) FROM " + kind.table() + " WHERE " + compare + " AND "
                + owner + live + " AND id <> ?", Integer.class, name, exceptId == null ? -1L : exceptId);
        return n != null && n > 0;
    }

    /**
     * The id an object name means inside a workspace: its own object first, then a Global one assigned to it (any
     * Global one without a workspace). Workflows match regardless of case, as the run does.
     */
    public Optional<Long> resolveName(OwnedKind kind, String name, Long workspaceId) {
        if (name == null || name.isBlank()) return Optional.empty();
        String compare = kind == OwnedKind.WORKFLOW ? "lower(name) = lower(?)" : "name = ?";
        if (!kind.ownable()) {
            List<Long> ids = jdbc.queryForList("SELECT id FROM " + kind.table() + " WHERE " + compare, Long.class, name);
            return ids.stream().findFirst();
        }
        if (workspaceId != null) {
            List<Long> own = jdbc.queryForList("SELECT id FROM " + kind.table() + " WHERE " + compare
                    + " AND workspace_id = ? ORDER BY id", Long.class, name, workspaceId);
            if (!own.isEmpty()) return Optional.of(own.get(0));
        }
        List<Long> global = jdbc.queryForList("SELECT id FROM " + kind.table() + " WHERE " + compare
                + " AND workspace_id IS NULL ORDER BY id", Long.class, name);
        for (Long id : global) {
            if (workspaceId == null || assignedTo(kind, String.valueOf(id)).contains(workspaceId)) return Optional.of(id);
        }
        return Optional.empty();
    }

    /** Every id carrying this name, in any workspace: to tell "missing" from "belongs elsewhere". */
    public List<Long> idsNamed(OwnedKind kind, String name) {
        if (name == null) return List.of();
        String compare = kind == OwnedKind.WORKFLOW ? "lower(name) = lower(?)" : "name = ?";
        return jdbc.queryForList("SELECT id FROM " + kind.table() + " WHERE " + compare, Long.class, name);
    }

    public String workspaceName(Long workspaceId) {
        if (workspaceId == null) return "Global";
        List<String> names = jdbc.queryForList("SELECT name FROM workspaces WHERE id = ?", String.class, workspaceId);
        return names.isEmpty() ? "workspace " + workspaceId : names.get(0);
    }

    public String nameOf(OwnedKind kind, String ref) {
        String column = kind == OwnedKind.CONNECTOR ? "label" : "name";
        List<String> names = jdbc.queryForList("SELECT " + column + " FROM " + kind.table() + " WHERE "
                + kind.keyColumn() + " = ?", String.class, key(kind, ref));
        return names.isEmpty() ? ref : names.get(0);
    }

    /** Whether a table exists; a failed statement would abort the surrounding transaction on PostgreSQL. */
    public boolean tableExists(String table) {
        Boolean found = jdbc.execute((java.sql.Connection c) -> {
            try (var rs = c.getMetaData().getTables(null, null, table, null)) {
                return rs.next();
            }
        });
        return Boolean.TRUE.equals(found);
    }

    private static Object key(OwnedKind kind, String ref) {
        if (!"id".equals(kind.keyColumn())) return ref;
        try {
            return Long.parseLong(ref.trim());
        } catch (NumberFormatException notAnId) {
            return -1L;
        }
    }
}

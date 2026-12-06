package ai.octryx.capisco.workspace;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccessDenied;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.*;

/** What one workspace owns and which Global objects are assigned to it, for its members and administrators. */
@Service
public class WorkspaceContent {

    private final JdbcTemplate jdbc;
    private final WorkspaceAccess access;
    private final WorkspaceOwnership ownership;

    public WorkspaceContent(JdbcTemplate jdbc, WorkspaceAccess access, WorkspaceOwnership ownership) {
        this.jdbc = jdbc;
        this.access = access;
        this.ownership = ownership;
    }

    /** Applications with their pages, and the workspace's own workflows, datasets and mapping lists. */
    public Map<String, Object> owned(long workspaceId) {
        requireMember(workspaceId);
        List<Map<String, Object>> applications = jdbc.queryForList("SELECT a.id, a.name, a.icon, a.type, a.start_path "
                + "AS \"startPath\" FROM applications a JOIN workspace_applications wa ON wa.application_id = a.id "
                + "WHERE wa.workspace_id = ? ORDER BY wa.position, a.name", workspaceId);
        for (Map<String, Object> app : applications)
            app.put("pages", jdbc.queryForList("SELECT id, name FROM appbuilder_page WHERE application_id = ? "
                    + "ORDER BY name, id", app.get("id")));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("applications", applications);
        out.put("workflows", named("workflows", workspaceId, ""));
        out.put("datasets", named("datasets", workspaceId, ""));
        out.put("mappingLists", named("mapping_lists", workspaceId, " AND is_active = TRUE"));
        return out;
    }

    /** The Global objects assigned to the workspace, by kind. */
    public Map<String, List<Map<String, Object>>> globals(long workspaceId) {
        requireMember(workspaceId);
        Map<String, List<Map<String, Object>>> out = new LinkedHashMap<>();
        for (OwnedKind kind : OwnedKind.values()) {
            if (!ownership.tableExists(kind.table())) continue;
            List<Map<String, Object>> items = new ArrayList<>();
            for (String ref : new TreeSet<>(ownership.assignedIn(kind, workspaceId))) {
                if (kind.ownable() && ownership.ownerOf(kind, ref).map(o -> !o.global()).orElse(true)) continue;
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("ref", ref);
                item.put("name", ownership.nameOf(kind, ref));
                items.add(item);
            }
            items.sort(Comparator.comparing(i -> String.valueOf(i.get("name")).toLowerCase(Locale.ROOT)));
            out.put(kind.name(), items);
        }
        return out;
    }

    /** The data sources assigned to the workspace, by id and name only, for building datasets there. */
    public List<Map<String, Object>> dataSources(long workspaceId) {
        requireMember(workspaceId);
        List<Map<String, Object>> out = new ArrayList<>();
        for (String ref : ownership.assignedIn(OwnedKind.DATA_SOURCE, workspaceId)) {
            out.addAll(jdbc.queryForList("SELECT id, name, source_type AS \"sourceType\" FROM datasources WHERE id = ?",
                    Long.parseLong(ref)));
        }
        out.sort(Comparator.comparing(row -> String.valueOf(row.get("name")).toLowerCase(Locale.ROOT)));
        return out;
    }

    private void requireMember(long workspaceId) {
        if (!access.canBuildIn(workspaceId))
            throw new WorkspaceAccessDenied("Only members of this workspace and administrators see its settings");
    }

    private List<Map<String, Object>> named(String table, long workspaceId, String filter) {
        return jdbc.queryForList("SELECT id, name FROM " + table + " WHERE workspace_id = ?" + filter
                + " ORDER BY lower(name), id", workspaceId);
    }
}

package ai.octryx.capisco.workspace;

import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * An application belongs to exactly one workspace; its pages and menu entries follow it. Builders create and change
 * applications only in the workspaces they build in.
 */
@Service
public class ApplicationPlacement {

    private final JdbcTemplate jdbc;
    private final WorkspaceOwnership ownership;
    private final WorkspaceAccess access;

    public ApplicationPlacement(JdbcTemplate jdbc, WorkspaceOwnership ownership, WorkspaceAccess access) {
        this.jdbc = jdbc;
        this.ownership = ownership;
        this.access = access;
    }

    /** The workspace a new application goes to; a builder must name one they build in. */
    public Long checkNew(Long workspaceId) {
        if (workspaceId == null) {
            access.requireAdmin("create an application outside a workspace");
            return null;
        }
        access.requireBuild(workspaceId, "an application");
        return workspaceId;
    }

    /** Refuses a change to an application in a workspace the user does not build in. */
    public void checkChange(Long applicationId) {
        if (access.isAdmin()) return;
        access.requireBuild(ownership.workspaceOfApplication(applicationId), "application " + applicationId);
    }

    /** Puts an application at the end of one workspace and takes it out of every other. */
    @Transactional
    public void place(long applicationId, long workspaceId) {
        jdbc.update("DELETE FROM workspace_applications WHERE application_id = ? AND workspace_id <> ?",
                applicationId, workspaceId);
        Integer present = jdbc.queryForObject("SELECT count(*) FROM workspace_applications WHERE application_id = ? "
                + "AND workspace_id = ?", Integer.class, applicationId, workspaceId);
        if (present != null && present > 0) return;
        Integer next = jdbc.queryForObject("SELECT coalesce(max(position), -1) + 1 FROM workspace_applications "
                + "WHERE workspace_id = ?", Integer.class, workspaceId);
        jdbc.update("INSERT INTO workspace_applications (workspace_id, application_id, position) VALUES (?, ?, ?)",
                workspaceId, applicationId, next == null ? 0 : next);
    }

    /** Application id -> owning workspace id, for listings. */
    public Map<Long, Long> workspaceByApplication() {
        Map<Long, Long> out = new HashMap<>();
        jdbc.query("SELECT application_id, workspace_id FROM workspace_applications ORDER BY workspace_id DESC",
                rs -> { out.put(rs.getLong(1), rs.getLong(2)); });
        return out;
    }

    /** Adds the owning workspace to each application and narrows the list to a builder's workspaces. */
    public List<Map<String, Object>> decorate(List<Map<String, Object>> applications) {
        Map<Long, Long> owners = workspaceByApplication();
        Set<Long> mine = access.isAdmin() ? null : access.builderWorkspaces();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> app : applications) {
            Long id = ((Number) app.get("id")).longValue();
            Long ws = owners.get(id);
            if (mine != null && (ws == null || !mine.contains(ws))) continue;
            Map<String, Object> copy = new LinkedHashMap<>(app);
            copy.put("workspaceId", ws);
            out.add(copy);
        }
        return out;
    }
}

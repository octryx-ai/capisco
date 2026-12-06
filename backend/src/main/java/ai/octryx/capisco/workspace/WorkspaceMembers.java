package ai.octryx.capisco.workspace;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.workspace.ownership.WorkspaceRuleViolation;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * The owners and builders of a workspace. Owners and administrators change them; membership never touches a user's
 * application roles.
 */
@Service
public class WorkspaceMembers {

    /** Owner and builder user names; an owner is never listed as builder too. */
    public record Members(List<String> owners, List<String> builders) {}

    private static final int PEOPLE_LIMIT = 20;

    private final JdbcTemplate jdbc;
    private final WorkspaceAccess access;
    private final AuditTrailService audit;

    public WorkspaceMembers(JdbcTemplate jdbc, WorkspaceAccess access, AuditTrailService audit) {
        this.jdbc = jdbc;
        this.access = access;
        this.audit = audit;
    }

    public Members of(long workspaceId) {
        return new Members(names("workspace_owners", workspaceId), names("workspace_builders", workspaceId));
    }

    /** Replaces both lists; refused for builders, unknown users, the administration workspace and self-removal. */
    @Transactional
    public Members update(long workspaceId, Collection<String> owners, Collection<String> builders) {
        access.requireManage(workspaceId, "change the members");
        if (Boolean.TRUE.equals(jdbc.queryForObject("SELECT built_in FROM workspaces WHERE id = ?", Boolean.class,
                workspaceId)))
            throw new WorkspaceRuleViolation("builtInMembers", "The administration workspace has no members");
        Set<String> newOwners = clean(owners);
        Set<String> newBuilders = clean(builders);
        newBuilders.removeAll(newOwners);
        List<String> unknown = new ArrayList<>();
        for (String name : union(newOwners, newBuilders)) if (!userExists(name)) unknown.add(name);
        if (!unknown.isEmpty())
            throw new WorkspaceRuleViolation("unknownUser", "Unknown user: " + String.join(", ", unknown));
        Members before = of(workspaceId);
        if (!access.isAdmin() && before.owners().contains(access.username()) && !newOwners.contains(access.username()))
            throw new WorkspaceRuleViolation("ownerSelfRemoval",
                    "You cannot remove yourself as owner; another owner or an administrator can");
        write("workspace_owners", workspaceId, newOwners);
        write("workspace_builders", workspaceId, newBuilders);
        Members after = of(workspaceId);
        audit.record("UPDATE", "WORKSPACE", String.valueOf(workspaceId), "Members: before owners " + before.owners()
                + ", builders " + before.builders() + "; after owners " + after.owners() + ", builders " + after.builders());
        return after;
    }

    /** Active users whose user name or name contains the text, for adding members. */
    public List<Map<String, Object>> people(long workspaceId, String query) {
        access.requireManage(workspaceId, "look up users");
        String like = "%" + (query == null ? "" : query.trim().toLowerCase(Locale.ROOT)) + "%";
        return jdbc.query("SELECT username, first_name, last_name FROM app_users WHERE is_active = TRUE AND "
                + "(lower(username) LIKE ? OR lower(coalesce(first_name, '') || ' ' || coalesce(last_name, '')) LIKE ?) "
                + "ORDER BY username", rs -> {
                    List<Map<String, Object>> out = new ArrayList<>();
                    while (rs.next() && out.size() < PEOPLE_LIMIT) {
                        Map<String, Object> person = new LinkedHashMap<>();
                        person.put("username", rs.getString(1));
                        String full = (Objects.toString(rs.getString(2), "") + " " + Objects.toString(rs.getString(3), ""))
                                .trim();
                        person.put("name", full.isEmpty() ? null : full);
                        out.add(person);
                    }
                    return out;
                }, like, like);
    }

    private List<String> names(String table, long workspaceId) {
        return jdbc.queryForList("SELECT username FROM " + table + " WHERE workspace_id = ? ORDER BY username",
                String.class, workspaceId);
    }

    private void write(String table, long workspaceId, Set<String> names) {
        jdbc.update("DELETE FROM " + table + " WHERE workspace_id = ?", workspaceId);
        for (String name : names) jdbc.update("INSERT INTO " + table + " (workspace_id, username) VALUES (?, ?)",
                workspaceId, name);
    }

    private boolean userExists(String name) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM app_users WHERE username = ?", Integer.class, name);
        return n != null && n > 0;
    }

    private static Set<String> clean(Collection<String> names) {
        Set<String> out = new TreeSet<>();
        if (names != null) for (String n : names) if (n != null && !n.isBlank()) out.add(n.trim());
        return out;
    }

    private static Set<String> union(Set<String> a, Set<String> b) {
        Set<String> out = new TreeSet<>(a);
        out.addAll(b);
        return out;
    }
}

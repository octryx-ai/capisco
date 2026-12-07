package ai.octryx.capisco.workspace.ownership;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;

/**
 * Who may do what in a workspace: an ADMIN everything; its owners manage members, settings and staging and build;
 * its builders build. Membership comes from the workspace's lists, never from a workspace the client claims.
 */
@Service
public class WorkspaceAccess {

    /** Endpoints that build: administrators, and members of a workspace (checked per workspace in the service). */
    public static final String MAY_BUILD = "hasRole('ADMIN') or @workspaceAccess.isBuilder()";
    /** Endpoints every user reads, and members build through. */
    public static final String MAY_READ_OR_BUILD = "hasAnyRole('USER','ADMIN') or @workspaceAccess.isBuilder()";

    private final JdbcTemplate jdbc;

    public WorkspaceAccess(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public boolean isAdmin() { return hasRole("ADMIN"); }

    /** True for a member (owner or builder) of at least one workspace. */
    public boolean isBuilder() { return !builderWorkspaces().isEmpty(); }

    public String username() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? "system" : auth.getName();
    }

    /** The workspaces the signed-in user builds in: those listing them as builder or owner. */
    public Set<Long> builderWorkspaces() {
        if (!signedIn()) return Set.of();
        return new TreeSet<>(jdbc.queryForList("SELECT workspace_id FROM workspace_builders WHERE username = ? "
                + "UNION SELECT workspace_id FROM workspace_owners WHERE username = ?", Long.class, username(), username()));
    }

    /** The workspaces a given user builds in, for checks made on their behalf (e.g. before notifying them). */
    public Set<Long> builderWorkspacesOf(String user) {
        if (user == null || user.isBlank()) return Set.of();
        return new TreeSet<>(jdbc.queryForList("SELECT workspace_id FROM workspace_builders WHERE username = ? "
                + "UNION SELECT workspace_id FROM workspace_owners WHERE username = ?", Long.class, user, user));
    }

    /** The workspaces the signed-in user owns. */
    public Set<Long> ownedWorkspaces() {
        if (!signedIn()) return Set.of();
        return new TreeSet<>(jdbc.queryForList("SELECT workspace_id FROM workspace_owners WHERE username = ?",
                Long.class, username()));
    }

    public boolean canBuildIn(Long workspaceId) {
        return isAdmin() || (workspaceId != null && builderWorkspaces().contains(workspaceId));
    }

    /** Owners and administrators manage members, settings, export and import of a workspace. */
    public boolean canManage(Long workspaceId) {
        return isAdmin() || (workspaceId != null && ownedWorkspaces().contains(workspaceId));
    }

    /** For {@code @PreAuthorize}: true when the user owns the workspace with this key. */
    public boolean managesKey(String key) {
        if (key == null || key.isBlank()) return false;
        List<Long> ids = jdbc.queryForList("SELECT id FROM workspaces WHERE workspace_key = ?", Long.class, key.trim());
        return !ids.isEmpty() && canManage(ids.get(0));
    }

    /** Throws unless the user may build in the workspace; Global (null) needs an ADMIN. */
    public void requireBuild(Long workspaceId, String what) {
        if (canBuildIn(workspaceId)) return;
        throw new WorkspaceAccessDenied(workspaceId == null
                ? "Only an administrator may change Global objects (" + what + ")"
                : "You may not build in this workspace (" + what + ")");
    }

    public void requireManage(Long workspaceId, String what) {
        if (!canManage(workspaceId))
            throw new WorkspaceAccessDenied("Only an owner of this workspace or an administrator may " + what);
    }

    public void requireAdmin(String what) {
        if (!isAdmin()) throw new WorkspaceAccessDenied("Only an administrator may " + what);
    }

    /** The workspace a new object goes to: the wish when the user may build there, else a refusal. */
    public Long chooseWorkspace(Long wish, boolean global, String what) {
        if (global) {
            requireAdmin("create Global objects (" + what + ")");
            return null;
        }
        if (wish == null) {
            if (isAdmin()) return null;
            Set<Long> mine = builderWorkspaces();
            if (mine.size() == 1) return mine.iterator().next();
            throw new WorkspaceRuleViolation("workspaceRequired", "Pick the workspace the " + what + " belongs to");
        }
        if (!Objects.equals(jdbc.queryForObject("SELECT count(*) FROM workspaces WHERE id = ?", Integer.class, wish), 1))
            throw new WorkspaceRuleViolation("unknownWorkspace", "Unknown workspace " + wish);
        requireBuild(wish, what);
        return wish;
    }

    private static boolean signedIn() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.isAuthenticated() && auth.getName() != null;
    }

    private static boolean hasRole(String role) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) return false;
        for (GrantedAuthority a : auth.getAuthorities()) {
            String name = a.getAuthority();
            if (role.equals(name) || ("ROLE_" + role).equals(name)) return true;
        }
        return false;
    }
}

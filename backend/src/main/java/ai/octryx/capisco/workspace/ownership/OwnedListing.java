package ai.octryx.capisco.workspace.ownership;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.function.Function;

/**
 * Narrows a list of owned objects to what one workspace may use: its own objects and the Global ones assigned to it.
 * Builders may ask only for the workspaces they build in.
 */
@Service
public class OwnedListing {

    private final JdbcTemplate jdbc;
    private final WorkspaceAccess access;

    public OwnedListing(JdbcTemplate jdbc, WorkspaceAccess access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    /** Every assignment of a kind: object ref -> workspace ids. */
    public Map<String, List<Long>> assignments(OwnedKind kind) {
        Map<String, List<Long>> out = new HashMap<>();
        jdbc.query("SELECT object_ref, workspace_id FROM workspace_global_assignments WHERE object_kind = ? "
                + "ORDER BY workspace_id", rs -> {
                    out.computeIfAbsent(rs.getString(1), k -> new ArrayList<>()).add(rs.getLong(2));
                }, kind.name());
        return out;
    }

    /**
     * The items one workspace may use. Without a workspace the list stays as the user's roles allow it today, since
     * pages read it at runtime too; a builder may ask only for a workspace they build in.
     */
    public <T> List<T> filter(OwnedKind kind, List<T> items, Function<T, Long> id, Function<T, Long> owner,
                              Long workspaceId) {
        if (workspaceId == null) return items;
        if (!access.isAdmin() && access.isBuilder() && !access.canBuildIn(workspaceId))
            throw new WorkspaceAccessDenied("You do not build in this workspace");
        Set<Long> scope = Set.of(workspaceId);
        Map<String, List<Long>> assigned = assignments(kind);
        List<T> out = new ArrayList<>();
        for (T item : items) {
            Long ws = owner.apply(item);
            boolean visible = ws != null ? scope.contains(ws)
                    : assigned.getOrDefault(String.valueOf(id.apply(item)), List.of()).stream().anyMatch(scope::contains);
            if (visible) out.add(item);
        }
        return out;
    }
}

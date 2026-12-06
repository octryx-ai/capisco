package ai.octryx.capisco.workspace;

import ai.octryx.capisco.workspace.ownership.*;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/** Who owns what: the App Builder's workspace picker, moves, assignments, application copies and the migration report. */
@RestController
@RequestMapping("/api/workspace-ownership")
public class WorkspaceOwnershipController {

    private final JdbcTemplate jdbc;
    private final WorkspaceAccess access;
    private final OwnershipMoves moves;
    private final ApplicationCopier copier;
    private final OwnershipMigrationReport report;

    public WorkspaceOwnershipController(JdbcTemplate jdbc, WorkspaceAccess access, OwnershipMoves moves,
                                        ApplicationCopier copier, OwnershipMigrationReport report) {
        this.jdbc = jdbc;
        this.access = access;
        this.moves = moves;
        this.copier = copier;
        this.report = report;
    }

    /** The workspaces the signed-in user builds in (all for an administrator), for the App Builder picker. */
    @GetMapping("/workspaces")
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    public Map<String, Object> buildable() {
        Set<Long> mine = access.isAdmin() ? null : access.builderWorkspaces();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> row : jdbc.queryForList("SELECT id, workspace_key, name, icon, color, built_in "
                + "FROM workspaces ORDER BY built_in, sort_order, name")) {
            long id = ((Number) row.get("id")).longValue();
            if (mine != null && !mine.contains(id)) continue;
            Map<String, Object> ws = new LinkedHashMap<>();
            ws.put("id", id);
            ws.put("key", row.get("workspace_key"));
            ws.put("name", row.get("name"));
            ws.put("icon", row.get("icon"));
            ws.put("color", row.get("color"));
            ws.put("builtIn", row.get("built_in"));
            out.add(ws);
        }
        return Map.of("workspaces", out, "admin", access.isAdmin());
    }

    /** Global objects of one kind with the workspaces they are assigned to (administrators). */
    @GetMapping("/{kind}")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> globals(@PathVariable String kind) {
        OwnedKind k = kind(kind);
        String where = k.ownable() ? " WHERE workspace_id IS NULL" : "";
        List<Map<String, Object>> out = new ArrayList<>();
        for (String ref : jdbc.queryForList("SELECT CAST(" + k.keyColumn() + " AS VARCHAR(255)) FROM " + k.table()
                + where + " ORDER BY 1", String.class)) out.add(moves.describe(k, ref));
        return out;
    }

    @GetMapping("/{kind}/{ref}")
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    public Map<String, Object> describe(@PathVariable String kind, @PathVariable String ref) {
        return moves.describe(kind(kind), ref);
    }

    @PostMapping("/{kind}/{id}/move-to-global")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> moveToGlobal(@PathVariable String kind, @PathVariable long id) {
        return moves.moveToGlobal(kind(kind), id);
    }

    @PostMapping("/{kind}/{id}/move-to-workspace")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> moveToWorkspace(@PathVariable String kind, @PathVariable long id,
                                               @RequestBody Map<String, Long> body) {
        Long target = body == null ? null : body.get("workspaceId");
        if (target == null) throw new WorkspaceRuleViolation("workspaceRequired", "Name the target workspace");
        return moves.moveToWorkspace(kind(kind), id, target);
    }

    @PutMapping("/{kind}/{ref}/assignments")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> assign(@PathVariable String kind, @PathVariable String ref,
                                      @RequestBody Map<String, List<Long>> body) {
        List<Long> ids = body == null ? List.of() : body.getOrDefault("workspaceIds", List.of());
        return moves.setAssignments(kind(kind), ref, ids == null ? List.of() : ids);
    }

    @PostMapping("/applications/{id}/copy")
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    public ResponseEntity<Map<String, Object>> copyApplication(@PathVariable long id,
                                                               @RequestBody Map<String, Object> body) {
        Object target = body == null ? null : body.get("workspaceId");
        if (target == null) throw new WorkspaceRuleViolation("workspaceRequired", "Name the target workspace");
        Object name = body.get("name");
        return ResponseEntity.ok(copier.copy(id, Long.parseLong(String.valueOf(target)),
                name == null ? null : String.valueOf(name)));
    }

    /** What the one-time ownership migration decided, for administrators. */
    @GetMapping("/migration-report")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> migrationReport() {
        return report.latest();
    }

    private static OwnedKind kind(String value) {
        return OwnedKind.parse(value).orElseThrow(() ->
                new WorkspaceRuleViolation("unknownKind", "Unknown object kind " + value));
    }
}

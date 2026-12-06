package ai.octryx.capisco.ontology;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccessDenied;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Who owns an ontology and who may work on it: a builder edits the ontologies of their workspaces, an administrator
 * every one including the Global ontology. The runtime of a workspace uses its own ontology, else an assigned Global.
 */
@Service
public class OntologyOwners {

    private final JdbcTemplate jdbc;
    private final WorkspaceAccess access;
    private final WorkspaceOwnership ownership;

    public OntologyOwners(JdbcTemplate jdbc, WorkspaceAccess access, WorkspaceOwnership ownership) {
        this.jdbc = jdbc;
        this.access = access;
        this.ownership = ownership;
    }

    /** The scope a workspace key (or {@code _global}) names; unknown keys are refused. */
    public OntologyScope scope(String ref) {
        if (OntologyScope.GLOBAL_KEY.equals(ref)) return new OntologyScope(null, ref, "Global", ontologyIdOf(null));
        List<Map<String, Object>> found = ref == null ? List.of()
                : jdbc.queryForList("SELECT id, name FROM workspaces WHERE workspace_key = ?", ref);
        if (found.isEmpty()) throw new IllegalArgumentException("Workspace '" + ref + "' not found.");
        long id = ((Number) found.get(0).get("id")).longValue();
        return new OntologyScope(id, ref, String.valueOf(found.get(0).get("name")), ontologyIdOf(id));
    }

    public OntologyScope scopeOf(Long workspaceId) {
        if (workspaceId == null) return scope(OntologyScope.GLOBAL_KEY);
        List<String> keys = jdbc.queryForList("SELECT workspace_key FROM workspaces WHERE id = ?", String.class, workspaceId);
        if (keys.isEmpty()) throw new IllegalArgumentException("Workspace " + workspaceId + " not found.");
        return scope(keys.get(0));
    }

    /** The scope with its ontology id when the ontology was created after the scope was read. */
    public OntologyScope current(OntologyScope scope) {
        return scope.ontologyId() != null ? scope : scope.withOntology(ontologyIdOf(scope.workspaceId()));
    }

    /** The scope with its ontology, created on first use. */
    public OntologyScope ensureOntology(OntologyScope scope) {
        if (scope.ontologyId() != null) return scope;
        Long existing = ontologyIdOf(scope.workspaceId());
        if (existing != null) return scope.withOntology(existing);
        jdbc.update("INSERT INTO ontologies (name, workspace_id, created_at) VALUES (?, ?, ?)",
                scope.name(), scope.workspaceId(), Timestamp.from(Instant.now()));
        return scope.withOntology(ontologyIdOf(scope.workspaceId()));
    }

    /** Throws unless the signed-in user may change this ontology: a builder of its workspace, or an administrator. */
    public void requireBuild(OntologyScope scope) {
        access.requireBuild(scope.workspaceId(), "ontology of " + scope.name());
    }

    /** The editor is open to the same people as the changes; nobody else reads drafts or suggestions. */
    public void requireView(OntologyScope scope) {
        if (!access.canBuildIn(scope.workspaceId())) {
            throw new WorkspaceAccessDenied("You may not open the ontology of " + scope.name());
        }
    }

    public boolean isAdmin() {
        return access.isAdmin();
    }

    /** The scopes the user may edit: Global and every workspace for administrators, a builder's own workspaces. */
    public List<OntologyScope> editable() {
        List<OntologyScope> out = new ArrayList<>();
        boolean admin = access.isAdmin();
        if (admin) out.add(scope(OntologyScope.GLOBAL_KEY));
        Set<Long> mine = admin ? null : access.builderWorkspaces();
        for (Map<String, Object> row : jdbc.queryForList(
                "SELECT id, workspace_key, name FROM workspaces ORDER BY built_in, sort_order, name")) {
            long id = ((Number) row.get("id")).longValue();
            if (mine != null && !mine.contains(id)) continue;
            out.add(new OntologyScope(id, String.valueOf(row.get("workspace_key")), String.valueOf(row.get("name")),
                    ontologyIdOf(id)));
        }
        return out;
    }

    /** The ontology a workspace's runtime uses: its own, else the Global ontology when it is assigned there. */
    public Optional<OntologyScope> runtimeScope(OntologyScope workspace) {
        if (workspace.ontologyId() != null || workspace.global()) return Optional.of(workspace);
        Long global = ontologyIdOf(null);
        if (global != null && ownership.assignedTo(OwnedKind.ONTOLOGY, String.valueOf(global)).contains(workspace.workspaceId())) {
            return Optional.of(new OntologyScope(null, OntologyScope.GLOBAL_KEY, "Global", global));
        }
        return Optional.of(workspace);
    }

    Long ontologyIdOf(Long workspaceId) {
        List<Long> ids = workspaceId == null
                ? jdbc.queryForList("SELECT id FROM ontologies WHERE workspace_id IS NULL ORDER BY id", Long.class)
                : jdbc.queryForList("SELECT id FROM ontologies WHERE workspace_id = ? ORDER BY id", Long.class, workspaceId);
        return ids.isEmpty() ? null : ids.get(0);
    }
}

package ai.octryx.capisco.ontology;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.OwnershipMoves;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccessDenied;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Which workspaces use the Global ontology, set by administrators from the editor. A workspace with an ontology of
 * its own keeps using that one; the assignment only matters where there is none.
 */
@Service
public class OntologyGlobalAssignments {

    private final OntologyOwners owners;
    private final OwnershipMoves moves;
    private final WorkspaceOwnership ownership;
    private final JdbcTemplate jdbc;

    public OntologyGlobalAssignments(OntologyOwners owners, OwnershipMoves moves, WorkspaceOwnership ownership,
                                     JdbcTemplate jdbc) {
        this.owners = owners;
        this.moves = moves;
        this.ownership = ownership;
        this.jdbc = jdbc;
    }

    /** Every workspace with whether the Global ontology is assigned to it and whether it has its own. */
    public Map<String, Object> view() {
        requireAdmin();
        Long global = owners.scope(OntologyScope.GLOBAL_KEY).ontologyId();
        Set<Long> assigned = global == null ? Set.of() : ownership.assignedTo(OwnedKind.ONTOLOGY, String.valueOf(global));
        List<Map<String, Object>> workspaces = new ArrayList<>();
        for (Map<String, Object> row : jdbc.queryForList("SELECT w.id, w.workspace_key, w.name, "
                + "(SELECT count(*) FROM ontologies o WHERE o.workspace_id = w.id) AS own FROM workspaces w "
                + "ORDER BY w.built_in, w.sort_order, w.name")) {
            long id = ((Number) row.get("id")).longValue();
            Map<String, Object> ws = new LinkedHashMap<>();
            ws.put("id", id);
            ws.put("key", row.get("workspace_key"));
            ws.put("name", row.get("name"));
            ws.put("assigned", assigned.contains(id));
            ws.put("ownOntology", ((Number) row.get("own")).longValue() > 0);
            workspaces.add(ws);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ontologyId", global);
        out.put("workspaces", workspaces);
        return out;
    }

    /** Assigns the Global ontology to exactly these workspaces, creating it on first use. */
    public Map<String, Object> assign(Collection<Long> workspaceIds) {
        requireAdmin();
        OntologyScope global = owners.ensureOntology(owners.scope(OntologyScope.GLOBAL_KEY));
        moves.setAssignments(OwnedKind.ONTOLOGY, String.valueOf(global.ontologyId()), workspaceIds);
        return view();
    }

    private void requireAdmin() {
        if (!owners.isAdmin()) throw new WorkspaceAccessDenied("Only an administrator assigns the Global ontology.");
    }
}

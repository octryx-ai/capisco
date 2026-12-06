package ai.octryx.capisco.ontology;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** What the ontology editor looks up beside the model: classified values, workflows for actions, navigation entries. */
@RestController
@RequestMapping("/api/ontology/admin/workspaces/{workspace}")
@PreAuthorize(WorkspaceAccess.MAY_BUILD)
public class OntologyEditorController {

    private final OntologyOwners owners;
    private final ClassificationReview classification;
    private final OntologyNavigation navigation;
    private final JdbcTemplate jdbc;

    public OntologyEditorController(OntologyOwners owners, ClassificationReview classification,
                                    OntologyNavigation navigation, JdbcTemplate jdbc) {
        this.owners = owners;
        this.classification = classification;
        this.navigation = navigation;
        this.jdbc = jdbc;
    }

    @GetMapping("/classification/{type}/{column}")
    public ClassificationReview.Review classification(@PathVariable String workspace, @PathVariable String type,
                                                      @PathVariable String column) {
        return classification.review(owners.scope(workspace), type, column);
    }

    /** Workflows an action may run: the workspace's own and the Global ones assigned to it. */
    @GetMapping("/workflows")
    public List<Map<String, Object>> workflows(@PathVariable String workspace) {
        OntologyScope scope = owners.scope(workspace);
        owners.requireView(scope);
        List<Map<String, Object>> out = new ArrayList<>();
        if (scope.global()) {
            out.addAll(jdbc.queryForList("SELECT id, name, active FROM workflows WHERE workspace_id IS NULL ORDER BY name"));
        } else {
            out.addAll(jdbc.queryForList("SELECT id, name, active FROM workflows WHERE workspace_id = ? ORDER BY name",
                    scope.workspaceId()));
            out.addAll(jdbc.queryForList("SELECT w.id, w.name, w.active FROM workflows w JOIN workspace_global_assignments a "
                    + "ON a.object_ref = CAST(w.id AS VARCHAR(255)) AND a.object_kind = ? WHERE w.workspace_id IS NULL "
                    + "AND a.workspace_id = ? ORDER BY w.name", OwnedKind.WORKFLOW.name(), scope.workspaceId()));
        }
        return out;
    }

    @GetMapping("/navigation")
    public List<Map<String, Object>> navigation(@PathVariable String workspace) {
        return navigation.templates(owners.scope(workspace));
    }

    @PostMapping("/navigation")
    public List<Map<String, Object>> addNavigation(@PathVariable String workspace) {
        return navigation.add(owners.scope(workspace));
    }

    @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
    public ResponseEntity<Map<String, Object>> refused(RuntimeException e) {
        return ResponseEntity.badRequest().body(Map.of("errors", List.of(String.valueOf(e.getMessage()))));
    }
}

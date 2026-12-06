package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.OntologyModel;
import ai.octryx.capisco.ontology.model.SuggestionStatus;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The ontology editor's endpoints: drafts, decisions, publishing, versions and their differences. Open to builders
 * for the ontologies of their workspaces and to administrators for every one; the service checks each call.
 */
@RestController
@RequestMapping("/api/ontology/admin")
@PreAuthorize(WorkspaceAccess.MAY_BUILD)
public class OntologyAdminController {

    /** One element ({@code key}) or several ({@code keys}) of one kind. */
    public record Decision(String kind, String key, List<String> keys, SuggestionStatus decision) {
        List<String> all() {
            return keys != null && !keys.isEmpty() ? keys : key == null ? List.of() : List.of(key);
        }
    }

    private final OntologyVersionService versions;
    private final OntologyOwners owners;

    public OntologyAdminController(OntologyVersionService versions, OntologyOwners owners) {
        this.versions = versions;
        this.owners = owners;
    }

    /** The ontologies the user may edit, with whether each has one yet. */
    @GetMapping("/scopes")
    public List<Map<String, Object>> scopes() {
        return owners.editable().stream().map(s -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("key", s.key());
            row.put("name", s.name());
            row.put("global", s.global());
            row.put("hasOntology", s.ontologyId() != null);
            return row;
        }).toList();
    }

    @GetMapping("/workspaces/{workspace}")
    public Map<String, Object> overview(@PathVariable String workspace) {
        OntologyScope scope = viewable(workspace);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("scope", Map.of("key", scope.key(), "name", scope.name(), "global", scope.global()));
        out.put("draft", versions.draft(scope).map(v -> OntologyVersionView.of(v, true)).orElse(null));
        out.put("versions", versions.versions(scope).stream().map(v -> OntologyVersionView.of(v, false)).toList());
        out.put("published", versions.published(scope).accepted());
        return out;
    }

    @GetMapping("/workspaces/{workspace}/versions/{number}")
    public Map<String, Object> version(@PathVariable String workspace, @PathVariable int number) {
        return OntologyVersionView.of(find(viewable(workspace), number), true);
    }

    /** Element by element, what changed from version {@code from} to version {@code to}. */
    @GetMapping("/workspaces/{workspace}/versions/{from}/diff/{to}")
    public List<OntologyDiff.Change> diff(@PathVariable String workspace, @PathVariable int from, @PathVariable int to) {
        OntologyScope scope = viewable(workspace);
        return OntologyDiff.between(OntologyJson.read(find(scope, from).getModel()),
                OntologyJson.read(find(scope, to).getModel()));
    }

    @PostMapping("/workspaces/{workspace}/draft")
    public Map<String, Object> openDraft(@PathVariable String workspace) {
        return OntologyVersionView.of(versions.openDraft(owners.scope(workspace)), true);
    }

    @PutMapping("/workspaces/{workspace}/draft")
    public Map<String, Object> editDraft(@PathVariable String workspace, @RequestBody OntologyModel edited) {
        return OntologyVersionView.of(versions.editDraft(owners.scope(workspace), edited), true);
    }

    @DeleteMapping("/workspaces/{workspace}/draft")
    public ResponseEntity<Void> discardDraft(@PathVariable String workspace) {
        versions.discardDraft(owners.scope(workspace));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/workspaces/{workspace}/draft/decisions")
    public Map<String, Object> decide(@PathVariable String workspace, @RequestBody Decision decision) {
        return OntologyVersionView.of(versions.decide(owners.scope(workspace), decision.kind(), decision.all(),
                decision.decision()), true);
    }

    @PostMapping("/workspaces/{workspace}/publish")
    public Map<String, Object> publish(@PathVariable String workspace) {
        return OntologyVersionView.of(versions.publish(owners.scope(workspace)), false);
    }

    @PostMapping("/workspaces/{workspace}/versions/{number}/activate")
    public Map<String, Object> activate(@PathVariable String workspace, @PathVariable int number) {
        return OntologyVersionView.of(versions.activate(owners.scope(workspace), number), false);
    }

    private OntologyScope viewable(String workspace) {
        OntologyScope scope = owners.scope(workspace);
        owners.requireView(scope);
        return scope;
    }

    private OntologyVersion find(OntologyScope scope, int number) {
        return versions.versions(scope).stream().filter(v -> v.getVersionNumber() == number).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Version " + number + " not found."));
    }

    @ExceptionHandler(OntologyValidationException.class)
    public ResponseEntity<Map<String, Object>> invalid(OntologyValidationException e) {
        return ResponseEntity.badRequest().body(Map.of("errors", e.problems()));
    }

    @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
    public ResponseEntity<Map<String, Object>> refused(RuntimeException e) {
        return ResponseEntity.badRequest().body(Map.of("errors", List.of(String.valueOf(e.getMessage()))));
    }
}

package ai.octryx.capisco.ontology;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** The workspaces the Global ontology is assigned to, read and set from the ontology editor by administrators. */
@RestController
@RequestMapping("/api/ontology/admin/global/assignments")
@PreAuthorize("hasRole('ADMIN')")
public class OntologyGlobalAssignmentController {

    public record Assignment(List<Long> workspaceIds) { }

    private final OntologyGlobalAssignments assignments;

    public OntologyGlobalAssignmentController(OntologyGlobalAssignments assignments) {
        this.assignments = assignments;
    }

    @GetMapping
    public Map<String, Object> view() {
        return assignments.view();
    }

    @PutMapping
    public Map<String, Object> assign(@RequestBody Assignment body) {
        return assignments.assign(body == null || body.workspaceIds() == null ? List.of() : body.workspaceIds());
    }
}

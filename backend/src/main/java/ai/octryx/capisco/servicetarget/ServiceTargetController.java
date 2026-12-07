package ai.octryx.capisco.servicetarget;

import ai.octryx.capisco.ontology.OntologyOwners;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

/** Service target policies of a workspace, for its builders: list, save a new version, versions, retire. */
@RestController
@RequestMapping("/api/service-targets/policies")
@PreAuthorize("isAuthenticated()")
public class ServiceTargetController {

    /** What the editor sends: the policy's definition and a note for the new version. */
    public record SaveRequest(PolicyDefinition definition, String note) { }

    private final ServiceTargetPolicies policies;
    private final OntologyOwners owners;

    public ServiceTargetController(ServiceTargetPolicies policies, OntologyOwners owners) {
        this.policies = policies;
        this.owners = owners;
    }

    @GetMapping
    public List<ServiceTargetPolicies.PolicyView> list(@RequestParam String workspace) {
        return policies.list(workspaceId(workspace));
    }

    @PutMapping("/{name}")
    public ResponseEntity<?> save(@RequestParam String workspace, @PathVariable String name, @RequestBody SaveRequest body) {
        try {
            return ResponseEntity.ok(policies.save(workspaceId(workspace), name, body.definition(), body.note()));
        } catch (IllegalArgumentException refused) {
            return ResponseEntity.badRequest().body(Map.of("error", String.valueOf(refused.getMessage())));
        }
    }

    @GetMapping("/{name}/versions")
    public List<ServiceTargetPolicies.VersionView> versions(@RequestParam String workspace, @PathVariable String name) {
        return found(() -> policies.versions(workspaceId(workspace), name));
    }

    @DeleteMapping("/{name}")
    public ResponseEntity<Void> retire(@RequestParam String workspace, @PathVariable String name) {
        found(() -> {
            policies.retire(workspaceId(workspace), name);
            return null;
        });
        return ResponseEntity.noContent().build();
    }

    private long workspaceId(String key) {
        Long id = owners.scope(key).workspaceId();
        if (id == null) throw new IllegalArgumentException("Service targets belong to a workspace");
        return id;
    }

    private static <T> T found(java.util.function.Supplier<T> call) {
        try {
            return call.get();
        } catch (NoSuchElementException missing) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND);
        }
    }
}

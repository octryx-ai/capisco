package ai.octryx.capisco.staging.controller;

import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.staging.model.GitTarget;
import ai.octryx.capisco.staging.repository.GitTargetRepository;
import ai.octryx.capisco.staging.service.GitService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/** The git targets staging pushes to and pulls from; a managed target comes from the environment and is read-only. */
@RestController
@RequestMapping("/api/staging")
public class StagingTargetController {

    private final GitTargetRepository targets;
    private final GitService git;

    public StagingTargetController(GitTargetRepository targets, GitService git) {
        this.targets = targets;
        this.git = git;
    }

    @GetMapping("/targets")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> list() {
        List<Map<String, Object>> allEntries = new ArrayList<>();
        for (GitTarget z : targets.findAll()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", z.getId());
            m.put("name", z.getName());
            m.put("description", z.getDescription());
            m.put("kind", z.getKind().name());
            m.put("location", z.getLocation());
            m.put("branch", z.getBranch());
            m.put("subdir", z.getSubdir());
            m.put("managed", z.isManaged());
            m.put("username", z.getUsername());
            // The secret is NEVER returned - only whether one is stored.
            m.put("secretSet", z.getSecret() != null && !z.getSecret().isBlank());
            m.put("authorName", z.getAuthorName());
            m.put("authorEmail", z.getAuthorEmail());
            m.put("active", z.isActive());
            m.put("lastSyncAt", z.getLastSyncAt());
            m.put("lastCommit", z.getLastCommit());
            allEntries.add(m);
        }
        return allEntries;
    }

    @PostMapping("/targets")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody GitTarget fresh) {
        // Only the environment defines a managed target (see StagingEnvironmentTarget).
        fresh.setId(null);
        fresh.setManaged(false);
        fresh.setSubdir(emptyToNull(GitService.normalizeSubdir(fresh.getSubdir())));
        String refused = refusal(fresh);
        if (refused != null) return ResponseEntity.badRequest().body(Map.of("error", refused));
        return ResponseEntity.ok(Map.of("id", targets.save(fresh).getId()));
    }

    @PutMapping("/targets/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> change(@PathVariable Long id, @RequestBody GitTarget changed) {
        return targets.findById(id).map(z -> {
            if (z.isManaged()) {
                return StagingController.managedIsReadOnly();
            }
            z.setName(changed.getName());
            z.setDescription(changed.getDescription());
            z.setKind(changed.getKind());
            z.setLocation(changed.getLocation());
            z.setBranch(changed.getBranch());
            z.setSubdir(emptyToNull(GitService.normalizeSubdir(changed.getSubdir())));
            z.setUsername(changed.getUsername());
            z.setAuthorName(changed.getAuthorName());
            z.setAuthorEmail(changed.getAuthorEmail());
            z.setActive(changed.isActive());
            // An empty secret means "leave unchanged" - otherwise it would be gone on the first edit, because the UI
            // never knows it.
            if (changed.getSecret() != null && !changed.getSecret().isBlank()) {
                z.setSecret(changed.getSecret());
            }
            String refused = refusal(z);
            if (refused != null) return ResponseEntity.badRequest().body(Map.of("error", refused));
            targets.save(z);
            return ResponseEntity.ok(Map.of("saved", true));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/targets/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (targets.findById(id).map(GitTarget::isManaged).orElse(false)) {
            return StagingController.managedIsReadOnly();
        }
        targets.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    /** Why the target's location breaks the folder or egress rules, or null when it is fine. */
    private String refusal(GitTarget target) {
        try {
            git.locations().check(target);
            return null;
        } catch (IllegalArgumentException | IllegalStateException | ConnectorException e) {
            return e.getMessage();
        }
    }

    private static String emptyToNull(String s) {
        return s == null || s.isEmpty() ? null : s;
    }
}

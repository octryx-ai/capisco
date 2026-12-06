package ai.octryx.capisco.workspace;

import ai.octryx.capisco.audit.service.AuditTrailService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/workspaces")
public class AppWorkspaceController {
    private final AppWorkspaceService service;
    private final AuditTrailService audit;
    private final AppWorkspaceTexts texts;

    public AppWorkspaceController(AppWorkspaceService service, AuditTrailService audit, AppWorkspaceTexts texts) {
        this.service = service; this.audit = audit; this.texts = texts;
    }

    /** Workspaces of the signed-in user, filtered by the roles of their applications. */
    @GetMapping("/mine")
    @PreAuthorize("isAuthenticated()")
    public List<Map<String, Object>> mine() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        Set<String> roles =
                auth.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .map(role -> role.startsWith("ROLE_") ? role.substring(5) : role)
                        .collect(Collectors.toSet());
        return service.mine(roles, auth.getName());
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> all() { return service.all(); }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody AppWorkspaceRules.Input input) {
        List<String> problems = service.problems(input, null);
        if (!problems.isEmpty())
            return ResponseEntity.badRequest().body(Map.of("errors", problems));
        AppWorkspace ws;
        try {
            ws = service.create(input);
        } catch (org.springframework.dao.DataIntegrityViolationException taken) {
            // Two admins creating the same key at the same moment: the unique index decides.
            return ResponseEntity.badRequest()
                    .body(Map.of("errors", List.of("Key \"" + input.key() + "\" is already used")));
        }
        texts.register(ws);
        audit.record(
                "CREATE",
                "WORKSPACE",
                String.valueOf(ws.getId()),
                "Created workspace " + ws.getKey());
        return ResponseEntity.status(HttpStatus.CREATED).body(AppWorkspaceService.dto(ws, null));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody AppWorkspaceRules.Input input) {
        var existing = service.find(id);
        if (existing.isEmpty()) return ResponseEntity.notFound().build();
        // A workspace keeps its key once it exists; validate against the stored one.
        AppWorkspaceRules.Input checked =
                input != null
                        ? new AppWorkspaceRules.Input(
                                existing.get().getKey(),
                                input.name(),
                                input.description(),
                                input.icon(),
                                input.color(),
                                input.sortOrder(),
                                input.applicationIds(),
                                input.startPath(),
                                input.builders(),
                                input.owners())
                        : input;
        List<String> problems = service.problems(checked, id);
        if (!problems.isEmpty())
            return ResponseEntity.badRequest().body(Map.of("errors", problems));
        return service.update(id, checked)
                .<ResponseEntity<?>>map(
                        ws -> {
                            texts.register(ws);
                            audit.record(
                                    "UPDATE",
                                    "WORKSPACE",
                                    String.valueOf(id),
                                    "Updated workspace " + ws.getKey());
                            return ResponseEntity.ok(AppWorkspaceService.dto(ws, null));
                        })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        return service.delete(id)
                .<ResponseEntity<?>>map(
                        deleted -> {
                            if (deleted.isEmpty())
                                return ResponseEntity.status(HttpStatus.CONFLICT)
                                        .body(
                                                Map.of(
                                                        "errors",
                                                        List.of(
                                                                "The administration workspace"
                                                                    + " cannot be deleted")));
                            texts.remove(deleted.get());
                            audit.record(
                                    "DELETE",
                                    "WORKSPACE",
                                    String.valueOf(id),
                                    "Deleted workspace " + deleted.get());
                            return ResponseEntity.noContent().build();
                        })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}

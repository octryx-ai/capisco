package ai.octryx.capisco.workflow.actionbutton;

import ai.octryx.capisco.audit.service.AuditTrailService;
import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * REST API for workflow action buttons: admins define buttons bound to a workflow,
 * users see the buttons they are allowed to use and trigger the workflow with them.
 */
@RestController
@RequestMapping("/api/workflow/action-buttons")
@PreAuthorize("isAuthenticated()")
public class WorkflowActionButtonController {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowActionButtonController.class);

    private final WorkflowActionButtonService service;
    private final AuditTrailService auditTrailService;

    public WorkflowActionButtonController(WorkflowActionButtonService service,
                                          AuditTrailService auditTrailService) {
        this.service = service;
        this.auditTrailService = auditTrailService;
    }

    /** All buttons (admin management view). */
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<WorkflowActionButton>> getAll() {
        return ResponseEntity.ok(service.getAll());
    }

    /** Buttons the current user may execute. */
    @GetMapping("/available")
    public ResponseEntity<List<WorkflowActionButton>> getAvailable(Authentication authentication) {
        return ResponseEntity.ok(service.getAvailableFor(rolesOf(authentication)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getById(@PathVariable Long id) {
        try {
            return ResponseEntity.ok(service.getById(id));
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@Valid @RequestBody WorkflowActionButton button,
                                    Authentication authentication) {
        try {
            WorkflowActionButton created = service.create(button, authentication.getName());
            auditTrailService.record("CREATE", "ACTION_BUTTON", String.valueOf(created.getId()),
                    "Created action button '" + created.getName() + "'");
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable Long id,
                                    @Valid @RequestBody WorkflowActionButton button) {
        try {
            WorkflowActionButton updated = service.update(id, button);
            auditTrailService.record("UPDATE", "ACTION_BUTTON", String.valueOf(id),
                    "Updated action button '" + updated.getName() + "'");
            return ResponseEntity.ok(updated);
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        try {
            service.delete(id);
            auditTrailService.record("DELETE", "ACTION_BUTTON", String.valueOf(id),
                    "Deleted action button with ID " + id);
            return ResponseEntity.noContent().build();
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        }
    }

    /**
     * Execute the workflow bound to the button. The request body is the (optional)
     * user input which overrides the button's input template defaults.
     */
    @PostMapping("/{id}/execute")
    public ResponseEntity<?> execute(@PathVariable Long id,
                                     @RequestBody(required = false) Map<String, Object> input,
                                     Authentication authentication) {
        try {
            Map<String, Object> result = service.execute(id, input,
                    authentication.getName(), rolesOf(authentication));
            return ResponseEntity.ok(result);
        } catch (EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            logger.error("Action button {} execution failed: {}", id, e.getMessage(), e);
            return ResponseEntity.internalServerError().body(Map.of("error", e.getMessage()));
        }
    }

    private List<String> rolesOf(Authentication authentication) {
        return authentication.getAuthorities().stream()
                .map(a -> a.getAuthority().replaceFirst("^ROLE_", ""))
                .toList();
    }
}

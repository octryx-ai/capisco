package ai.octryx.capisco.assistant;

import org.springframework.web.bind.annotation.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.http.*;
import java.util.*;

/** Administration works even when inference is disabled and never invokes AI tools. */
@RestController
@RequestMapping("/api/assistant/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AssistantAccessController {
    private final AssistantAccess access;
    private final AssistantIdentity identity;

    public AssistantAccessController(AssistantAccess access, AssistantIdentity identity) {
        this.access = access;
        this.identity = identity;
    }

    private void admin() {
        if (!identity.admin())
            throw new org.springframework.security.access.AccessDeniedException(
                    "assistant.accessDenied");
    }

    @GetMapping("/policy")
    public Map<String, Object> get() {
        admin();
        return Map.of(
                "configuration", access.configuration(), "catalog", AssistantModelCatalog.models());
    }

    @PutMapping("/policy")
    public AssistantAccess.Configuration put(@RequestBody AssistantAccess.Configuration config) {
        admin();
        return access.update(config, identity.owner());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> bad(IllegalArgumentException e) {
        return ResponseEntity.badRequest()
                .body(Map.of("messageKey", AssistantRunService.safeError(e)));
    }

    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> denied(
            org.springframework.security.access.AccessDeniedException e) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("messageKey", AssistantRunService.safeError(e)));
    }
}

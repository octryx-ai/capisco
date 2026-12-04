package ai.octryx.capisco.appbuilder.action;

import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/page-actions")
@PreAuthorize("hasAnyRole('USER','ADMIN')")
public class PageActionController {

    private final PageActionService service;

    public PageActionController(PageActionService service) {
        this.service = service;
    }

    @GetMapping
    public List<PageActionService.Descriptor> catalog() {
        return service.catalog();
    }

    @PostMapping("/{actionId}/execute")
    public Map<String, Object> execute(@PathVariable String actionId, @RequestBody PageActionService.ExecuteRequest request) {
        return service.execute(actionId, request);
    }

    /** A translatable key: two to four dot-separated words (pageAction.denied, pageAction.input.invalid). */
    static final String KEY = "[A-Za-z]+(\\.[A-Za-z]+){1,3}";

    @ExceptionHandler(PageProviderException.class)
    public ResponseEntity<Map<String, Object>> failed(PageProviderException e) {
        return ResponseEntity.status(e.status()).body(Map.of("error", e.key(), "message", e.getMessage()));
    }

    /** Refusals of the action keep their key (e.g. pageAction.denied) so the page can translate them. */
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, Object>> refused(ResponseStatusException e) {
        String key = e.getReason() != null && e.getReason().matches(KEY) ? e.getReason() : "pageAction.failed";
        return ResponseEntity.status(e.getStatusCode()).body(Map.of("error", key, "message", key));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, Object>> denied(AccessDeniedException e) {
        String key = e.getMessage() != null && e.getMessage().matches(KEY) ? e.getMessage() : "pageAction.denied";
        return ResponseEntity.status(403).body(Map.of("error", key, "message", key));
    }
}

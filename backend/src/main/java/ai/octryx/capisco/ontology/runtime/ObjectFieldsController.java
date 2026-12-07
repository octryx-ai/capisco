package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.runtime.FieldViewModel.HistoryEntry;
import ai.octryx.capisco.ontology.runtime.FieldViewModel.ObjectFieldsView;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/**
 * Record fields of an object page: read them, read their history, and save them through the type's save workflow.
 * A save is checked first, so refused values come back per field and the workflow does not start.
 */
@RestController
@RequestMapping("/api/ontology/runtime/objects/{type}/{id}/fields")
@PreAuthorize("isAuthenticated()")
public class ObjectFieldsController {

    private final ObjectFields fields;
    private final ObjectActions actions;

    public ObjectFieldsController(ObjectFields fields, ObjectActions actions) {
        this.fields = fields;
        this.actions = actions;
    }

    @GetMapping
    public ObjectFieldsView view(@RequestParam(required = false) String workspace, @PathVariable String type,
                                 @PathVariable String id) {
        return found(() -> fields.view(workspace, type, id));
    }

    @GetMapping("/history")
    public List<HistoryEntry> history(@RequestParam(required = false) String workspace, @PathVariable String type,
                                      @PathVariable String id) {
        return found(() -> fields.history(workspace, type, id));
    }

    /** Body {@code {"values": {"field": value}}}; answers the run, or 400 with {@code problems} per field. */
    @PostMapping
    public ResponseEntity<Map<String, Object>> save(@RequestParam(required = false) String workspace, @PathVariable String type,
                                                    @PathVariable String id, @RequestBody Map<String, Object> body) {
        Map<String, Object> values = body.get("values") instanceof Map<?, ?> m ? cast(m) : Map.of();
        Map<String, String> problems = found(() -> fields.check(workspace, type, id, values));
        if (!problems.isEmpty()) return ResponseEntity.badRequest().body(Map.of("success", false, "problems", problems));
        try {
            return ResponseEntity.ok(found(() -> actions.saveFields(workspace, type, id, values)));
        } catch (IllegalStateException cannot) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", String.valueOf(cannot.getMessage())));
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> cast(Map<?, ?> m) {
        return (Map<String, Object>) m;
    }

    private static <T> T found(Supplier<T> call) {
        try {
            return call.get();
        } catch (ObjectNotFoundException missing) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }
}

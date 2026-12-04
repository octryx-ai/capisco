package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.DialogDefinition;
import ai.octryx.capisco.appbuilder.repository.DialogDefinitionRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Dialog library: readable by every signed-in user (pages need the fields at runtime), writable by ADMIN. */
@RestController
@RequestMapping("/api/appbuilder/dialogs")
public class DialogLibraryController {

    private final DialogDefinitionRepository repo;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public DialogLibraryController(DialogDefinitionRepository repo) {
        this.repo = repo;
    }

    private String currentUser() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null ? auth.getName() : "system";
    }

    /**
     * The field list has to be a JSON array. Letting invalid JSON through here
     * would mean the dialog only fails when the business user clicks - and then
     * without a recognisable reason.
     */
    private String checkFields(String fields) {
        if (fields == null || fields.isBlank()) return null;
        try {
            var tree = objectMapper.readTree(fields);
            if (!tree.isArray()) {
                throw new IllegalArgumentException("fields must be a JSON array");
            }
            return fields;
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("fields is not valid JSON: " + e.getMessage());
        }
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public List<DialogDefinition> list() {
        return repo.findAllByOrderByNameAsc();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> get(@PathVariable Long id) {
        return repo.findById(id).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody DialogDefinition body) {
        if (body.getName() == null || body.getName().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "name is required"));
        }
        if (repo.findByName(body.getName().trim()).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("error", "a dialog with this name already exists"));
        }
        try {
            body.setFieldsJson(checkFields(body.getFieldsJson()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
        body.setId(null);
        body.setName(body.getName().trim());
        body.setUpdatedBy(currentUser());
        return ResponseEntity.ok(repo.save(body));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody DialogDefinition body) {
        return repo.findById(id)
                .map(present -> {
                    if (body.getName() != null && !body.getName().isBlank()) {
                        present.setName(body.getName().trim());
                    }
                    present.setDescription(body.getDescription());
                    present.setTitle(body.getTitle());
                    if (body.getPurpose() != null) {
                        present.setPurpose(body.getPurpose());
                    }
                    try {
                        present.setFieldsJson(checkFields(body.getFieldsJson()));
                    } catch (IllegalArgumentException e) {
                        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
                    }
                    present.setUpdatedBy(currentUser());
                    return ResponseEntity.ok(repo.save(present));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (!repo.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        repo.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}

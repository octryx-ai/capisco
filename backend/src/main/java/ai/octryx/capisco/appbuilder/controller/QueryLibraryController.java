package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.QueryDefinition;
import ai.octryx.capisco.appbuilder.repository.QueryDefinitionRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Central query library: readable by every signed-in user, writable by ADMIN. */
@RestController
@RequestMapping("/api/appbuilder/query-library")
public class QueryLibraryController {

    private final QueryDefinitionRepository repo;

    public QueryLibraryController(QueryDefinitionRepository repo) {
        this.repo = repo;
    }

    private String currentUser() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null ? auth.getName() : "system";
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public List<QueryDefinition> list() {
        return repo.findAllByOrderByNameAsc();
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody QueryDefinition body) {
        if (body.getName() == null || body.getName().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "name is required"));
        }
        if (repo.findByName(body.getName().trim()).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("error", "a query with this name already exists"));
        }
        body.setId(null);
        body.setName(body.getName().trim());
        body.setUpdatedBy(currentUser());
        return ResponseEntity.ok(repo.save(body));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody QueryDefinition body) {
        return repo.findById(id)
                .map(present -> {
                    if (body.getName() != null && !body.getName().isBlank()) {
                        present.setName(body.getName().trim());
                    }
                    present.setDescription(body.getDescription());
                    present.setDatasetId(body.getDatasetId());
                    present.setSql(body.getSql());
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

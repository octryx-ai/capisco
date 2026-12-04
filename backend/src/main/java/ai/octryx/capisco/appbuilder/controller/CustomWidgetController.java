package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.CustomWidget;
import ai.octryx.capisco.appbuilder.repository.CustomWidgetRepository;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Custom AppBuilder widgets: readable by every signed-in user, writable by ADMIN. */
@RestController
@RequestMapping("/api/appbuilder/custom-widgets")
@PreAuthorize("isAuthenticated()")
public class CustomWidgetController {

    private final CustomWidgetRepository repository;

    public CustomWidgetController(CustomWidgetRepository repository) {
        this.repository = repository;
    }

    /** Active widgets for the palette and the renderer. */
    @GetMapping
    public ResponseEntity<List<CustomWidget>> getEnabled() {
        return ResponseEntity.ok(repository.findByEnabledTrueOrderByLabelAsc());
    }

    /** All widgets (administration). */
    @GetMapping("/all")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<CustomWidget>> getAll() {
        return ResponseEntity.ok(repository.findAll());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@Valid @RequestBody CustomWidget widget, Authentication auth) {
        if (repository.existsByName(widget.getName())) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "A widget with the name '" + widget.getName() + "' already exists"));
        }
        widget.setId(null);
        widget.setCreatedBy(auth.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(repository.save(widget));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable Long id, @Valid @RequestBody CustomWidget changes) {
        return repository.findById(id).<ResponseEntity<?>>map(existing -> {
            if (!existing.getName().equals(changes.getName()) && repository.existsByName(changes.getName())) {
                return ResponseEntity.badRequest().body(Map.of("error",
                        "A widget with the name '" + changes.getName() + "' already exists"));
            }
            existing.setName(changes.getName());
            existing.setLabel(changes.getLabel());
            existing.setDescription(changes.getDescription());
            existing.setIcon(changes.getIcon());
            existing.setCategory(changes.getCategory());
            existing.setCode(changes.getCode());
            existing.setPropertiesSchema(changes.getPropertiesSchema());
            existing.setEnabled(changes.isEnabled());
            return ResponseEntity.ok(repository.save(existing));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (!repository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        repository.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}

package ai.octryx.capisco.environment;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/** Management of the per-environment values; a secret value is never returned, not even to an administrator. */
@RestController
@RequestMapping("/api/environment-variables")
public class EnvironmentVariableController {

    private final EnvironmentVariableRepository repository;
    private final EnvironmentVariableService service;

    public EnvironmentVariableController(EnvironmentVariableRepository repository,
                                         EnvironmentVariableService service) {
        this.repository = repository;
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> list() {
        List<Map<String, Object>> allEntries = new ArrayList<>();
        for (EnvironmentVariable v : repository.findAllByOrderByNameAsc()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", v.getId());
            m.put("name", v.getName());
            m.put("description", v.getDescription());
            m.put("secret", v.isSecret());
            m.put("set", v.isSet());
            m.put("value", v.isSecret() ? null : v.getValue());
            m.put("updatedAt", v.getUpdatedAt());
            m.put("updatedBy", v.getUpdatedBy());
            allEntries.add(m);
        }
        return allEntries;
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> save(@RequestBody Map<String, Object> body, Authentication auth) {
        String name = String.valueOf(body.getOrDefault("name", "")).trim();
        if (name.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "name required"));
        }
        EnvironmentVariable v = repository.findByName(name).orElseGet(EnvironmentVariable::new);
        v.setName(name);
        if (body.containsKey("description")) {
            v.setDescription(Objects.toString(body.get("description"), null));
        }
        if (body.containsKey("secret")) {
            v.setSecret(Boolean.parseBoolean(String.valueOf(body.get("secret"))));
        }
        // An empty value means "leave unchanged" - otherwise every save of the
        // description would delete the secret the user interface never knows.
        Object value = body.get("value");
        if (value != null && !String.valueOf(value).isBlank()) {
            v.setValue(String.valueOf(value));
        }
        v.setUpdatedBy(auth != null ? auth.getName() : null);
        repository.save(v);
        service.discard();
        return ResponseEntity.ok(Map.of("id", v.getId(), "set", v.isSet()));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        repository.deleteById(id);
        service.discard();
        return ResponseEntity.noContent().build();
    }
}

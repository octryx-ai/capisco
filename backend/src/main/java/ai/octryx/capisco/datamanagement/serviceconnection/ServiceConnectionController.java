package ai.octryx.capisco.datamanagement.serviceconnection;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Management of the service connections. The secret NEVER travels back - neither singly nor in the list. */
@RestController
@RequestMapping("/api/service-connections")
public class ServiceConnectionController {

    private final ServiceConnectionRepository repository;

    public ServiceConnectionController(ServiceConnectionRepository repository) {
        this.repository = repository;
    }

    private Map<String, Object> asResponse(ServiceConnection v) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", v.getId());
        m.put("name", v.getName());
        m.put("description", v.getDescription());
        m.put("baseUrl", v.getBaseUrl());
        m.put("authMode", v.getAuthMode().name());
        m.put("headerName", v.getHeaderName());
        m.put("username", v.getUsername());
        // Only the fact, not the value.
        m.put("secretSet", v.getSecret() != null && !v.getSecret().isBlank());
        m.put("timeoutMs", v.getTimeoutMs());
        m.put("active", v.isActive());
        m.put("updatedAt", v.getUpdatedAt());
        m.put("updatedBy", v.getUpdatedBy());
        return m;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public List<Map<String, Object>> allEntries() {
        return repository.findAll().stream().map(this::asResponse).toList();
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body, Authentication auth) {
        String name = text(body.get("name"));
        if (name == null || name.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "name is required"));
        }
        if (repository.findByName(name).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("error", "A connection named '" + name + "' already exists"));
        }
        ServiceConnection v = new ServiceConnection();
        v.setName(name);
        adopt(v, body, auth);
        return ResponseEntity.ok(asResponse(repository.save(v)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> change(@PathVariable Long id, @RequestBody Map<String, Object> body,
                                     Authentication auth) {
        return repository.findById(id).map(v -> {
            if (body.get("name") != null) v.setName(text(body.get("name")));
            adopt(v, body, auth);
            return ResponseEntity.ok(asResponse(repository.save(v)));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (!repository.existsById(id)) return ResponseEntity.notFound().build();
        repository.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    private void adopt(ServiceConnection v, Map<String, Object> body, Authentication auth) {
        if (body.containsKey("description")) v.setDescription(text(body.get("description")));
        if (body.containsKey("baseUrl")) v.setBaseUrl(text(body.get("baseUrl")));
        if (body.containsKey("headerName")) v.setHeaderName(text(body.get("headerName")));
        if (body.containsKey("username")) v.setUsername(text(body.get("username")));
        if (body.containsKey("timeoutMs") && body.get("timeoutMs") instanceof Number n) {
            v.setTimeoutMs(n.intValue());
        }
        if (body.containsKey("active")) v.setActive(!Boolean.FALSE.equals(body.get("active")));
        if (body.get("authMode") != null) {
            v.setAuthMode(ServiceConnection.AuthMode.valueOf(text(body.get("authMode")).toUpperCase()));
        }
        // An empty secret means "leave unchanged", not "delete": otherwise every
        // save from the user interface would remove the key, because the field
        // never comes back filled from there.
        String secret = text(body.get("secret"));
        if (secret != null && !secret.isBlank()) {
            v.setSecret(secret);
        } else if (Boolean.TRUE.equals(body.get("clearSecret"))) {
            v.setSecret(null);
        }
        v.setUpdatedBy(auth != null ? auth.getName() : "system");
    }

    private String text(Object o) {
        return o == null ? null : String.valueOf(o);
    }
}

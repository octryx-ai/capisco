package ai.octryx.capisco.datamanagement.cloudaccount;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Management of the cloud accounts (ADMIN). The secret never leaves the server:
 * responses contain only hasSecret; on update the stored secret is kept when
 * none is sent.
 */
@RestController
@RequestMapping("/api/cloud-accounts")
public class CloudAccountController {

    private final CloudAccountRepository repo;

    public CloudAccountController(CloudAccountRepository repo) {
        this.repo = repo;
    }

    private String currentUser() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null ? auth.getName() : "system";
    }

    private Map<String, Object> toDto(CloudAccount a) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", a.getId());
        dto.put("name", a.getName());
        dto.put("description", a.getDescription());
        dto.put("provider", a.getProvider());
        dto.put("authMode", a.getAuthMode() != null ? a.getAuthMode().name() : "DEFAULT_CHAIN");
        dto.put("region", a.getRegion());
        dto.put("accessKeyId", a.getAccessKeyId());
        dto.put("hasSecret", a.getSecretKey() != null && !a.getSecretKey().isBlank());
        dto.put("updatedAt", a.getUpdatedAt());
        dto.put("updatedBy", a.getUpdatedBy());
        return dto;
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> list() {
        return repo.findAllByOrderByNameAsc().stream().map(this::toDto).toList();
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        String name = String.valueOf(body.getOrDefault("name", "")).trim();
        if (name.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "name is required"));
        }
        if (repo.findByName(name).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("error", "an account with this name already exists"));
        }
        CloudAccount a = new CloudAccount();
        a.setName(name);
        applyBody(a, body);
        a.setUpdatedBy(currentUser());
        return ResponseEntity.ok(toDto(repo.save(a)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return repo.findById(id)
                .map(a -> {
                    Object name = body.get("name");
                    if (name != null && !String.valueOf(name).isBlank()) {
                        a.setName(String.valueOf(name).trim());
                    }
                    applyBody(a, body);
                    a.setUpdatedBy(currentUser());
                    return ResponseEntity.ok(toDto(repo.save(a)));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    private void applyBody(CloudAccount a, Map<String, Object> body) {
        if (body.containsKey("description")) {
            a.setDescription(body.get("description") != null ? String.valueOf(body.get("description")) : null);
        }
        if (body.containsKey("region")) {
            a.setRegion(body.get("region") != null ? String.valueOf(body.get("region")) : null);
        }
        if (body.containsKey("authMode")) {
            a.setAuthMode(CloudAccount.AuthMode.valueOf(String.valueOf(body.get("authMode"))));
        }
        if (body.containsKey("accessKeyId")) {
            a.setAccessKeyId(body.get("accessKeyId") != null ? String.valueOf(body.get("accessKeyId")) : null);
        }
        // Only overwrite the secret when a new one was sent
        Object secret = body.get("secretKey");
        if (secret != null && !String.valueOf(secret).isBlank()) {
            a.setSecretKey(String.valueOf(secret));
        }
        // The default chain needs no keys - remove any leftovers
        if (a.getAuthMode() == CloudAccount.AuthMode.DEFAULT_CHAIN) {
            a.setAccessKeyId(null);
            a.setSecretKey(null);
        }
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

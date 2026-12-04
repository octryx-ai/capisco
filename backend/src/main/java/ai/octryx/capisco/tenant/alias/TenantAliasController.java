package ai.octryx.capisco.tenant.alias;

import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * The names a tenant is addressed by, and the configuration each of them
 * carries of its own. See {@link TenantAlias} for what an alias is.
 */
@RestController
@RequestMapping("/api/tenant-aliases")
@PreAuthorize("hasRole('ADMIN')")
public class TenantAliasController {

    private final TenantAliasService service;

    public TenantAliasController(TenantAliasService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<TenantAlias>> all() {
        return ResponseEntity.ok(service.all());
    }

    @GetMapping("/by-tenant/{tenantId}")
    public ResponseEntity<List<TenantAlias>> forTenant(@PathVariable Long tenantId) {
        return ResponseEntity.ok(service.forTenant(tenantId));
    }

    @PostMapping("/by-tenant/{tenantId}")
    public ResponseEntity<?> create(@PathVariable Long tenantId, @Valid @RequestBody TenantAlias alias) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(tenantId, alias));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @Valid @RequestBody TenantAlias alias) {
        return ResponseEntity.ok(service.update(id, alias));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }

    /** The name is taken - by whom is the part that makes it fixable. */
    @org.springframework.web.bind.annotation.ExceptionHandler(AliasKeyInUseException.class)
    public ResponseEntity<Map<String, Object>> taken(AliasKeyInUseException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                "error", "tenant.alias.keyInUse",
                "value", e.getAliasKey(),
                "tenant", e.getOtherTenant()));
    }

    @org.springframework.web.bind.annotation.ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> invalid(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }

    @org.springframework.web.bind.annotation.ExceptionHandler(EntityNotFoundException.class)
    public ResponseEntity<Map<String, Object>> missing(EntityNotFoundException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
    }
}

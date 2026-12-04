package ai.octryx.capisco.tenant;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.*;

/**
 * The signed-in user's tenants as a tree (id, name, parentId) - for the share dialog of saved table
 * views.
 */
@RestController
@RequestMapping("/api/tenants")
public class TenantTreeController {

    private static final Logger log = LoggerFactory.getLogger(TenantTreeController.class);

    private final TenantRepository tenantRepository;
    private final TenantContextService tenants;

    @Autowired
    public TenantTreeController(TenantRepository tenantRepository, TenantContextService tenants) {
        this.tenantRepository = tenantRepository;
        this.tenants = tenants;
    }

    @GetMapping("/my-tree")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> getMyTenantTree() {
        Collection<Tenant> visible;
        try {
            visible = tenants.visibleTenants().<Collection<Tenant>>map(set -> set)
                    .orElseGet(tenantRepository::findAll);
        } catch (AccessDeniedException noScope) {
            // Nobody signed in, or a user without any assignment: no tenants.
            return ResponseEntity.ok(Collections.emptyList());
        }
        List<Map<String, Object>> result = new ArrayList<>();
        for (Tenant t : visible) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", t.getId());
            row.put("name", t.getName());
            row.put("parentId", t.getParentId());
            result.add(row);
        }
        log.debug("Tenant my-tree returns {} entries", result.size());
        return ResponseEntity.ok(result);
    }
}

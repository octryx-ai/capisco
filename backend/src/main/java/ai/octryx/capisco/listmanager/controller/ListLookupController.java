package ai.octryx.capisco.listmanager.controller;

import ai.octryx.capisco.listmanager.dto.ListLookupResult;
import ai.octryx.capisco.listmanager.service.ListLookupService;
import ai.octryx.capisco.tenant.TenantContextService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Looks values up in the reference lists available to the caller's tenant. */
@RestController
@PreAuthorize("hasAnyRole('USER','ADMIN')")
@RequestMapping("/api/list-manager/lookup")
public class ListLookupController {

    private final ListLookupService lookups;
    private final TenantContextService tenantContext;

    public ListLookupController(ListLookupService lookups, TenantContextService tenantContext) {
        this.lookups = lookups;
        this.tenantContext = tenantContext;
    }

    /** The active lists in which the values were found. */
    @PostMapping
    public ResponseEntity<List<ListLookupResult>> lookupInAllLists(@RequestParam(required = false) Long tenantId,
                                                                   @RequestBody Map<String, String> values) {
        return ResponseEntity.ok(lookups.lookupInAll(tenantContext.resolveTenantId(tenantId), values));
    }

    /** The result for one list, named as the caller's tenant sees it. */
    @PostMapping("/{listName}")
    public ResponseEntity<ListLookupResult> lookupInList(@PathVariable String listName,
                                                         @RequestParam(required = false) Long tenantId,
                                                         @RequestBody Map<String, String> values) {
        return ResponseEntity.ok(lookups.lookupByName(tenantContext.resolveTenantId(tenantId), listName, values));
    }

    /** A foreign tenant is a 403 with its message; the handler is outside the class-level role check. */
    @PreAuthorize("permitAll()")
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> handleAccessDenied(AccessDeniedException e) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", e.getMessage()));
    }
}

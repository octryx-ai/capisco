package ai.octryx.capisco.listmanager.controller;

import ai.octryx.capisco.listmanager.dto.*;
import ai.octryx.capisco.listmanager.service.ListColumnService;
import ai.octryx.capisco.listmanager.service.ListManagementService;
import ai.octryx.capisco.tenant.TenantContextService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;

/**
 * Reference list management (lookup lists, code lists, allow lists). The dividing line here does not run between
 * reading and writing but between business work and configuration: maintaining entries is the clerk's daily job -
 * adding or removing an entry has to be something they can do themselves, or the application is worthless to them.
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/list-manager")
@CrossOrigin(origins = "*", maxAge = 3600)
public class ListManagementController {

    @Autowired
    private ListManagementService listManagementService;

    @Autowired
    private ListColumnService listColumnService;

    @Autowired
    private TenantContextService tenantContext;

    // Tenant Endpoints for Admin
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/tenants")  
    public ResponseEntity<List<Map<String, Object>>> getAllTenants() {
        List<Map<String, Object>> tenants = listManagementService.getAllTenantsHierarchical();
        // Only the caller's visible tenants: the picker offers exactly what resolveTenantId accepts.
        var visible = tenantContext.visibleTenantIds();
        if (visible.isPresent()) {
            tenants = tenants.stream()
                    .filter(t -> t.get("id") instanceof Number n && visible.get().contains(n.longValue()))
                    .toList();
        }
        return ResponseEntity.ok(tenants);
    }

    // List Definition Endpoints
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/definitions")
    public ResponseEntity<Page<ListDefinitionDTO>> getListDefinitions(
            @RequestParam(required = false) Long tenantId,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String dateFrom,
            @RequestParam(required = false) String dateTo,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "name") String sortBy,
            @RequestParam(defaultValue = "asc") String sortDir) {
        
        Long effectiveTenantId = tenantContext.resolveTenantId(tenantId);
        Pageable pageable = PageRequest.of(page, size);
        Page<ListDefinitionDTO> definitions = listManagementService.getListDefinitionsWithFilters(
            effectiveTenantId, search, status, dateFrom, dateTo, pageable, sortBy, sortDir);
        return ResponseEntity.ok(definitions);
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/definitions/{id}")
    public ResponseEntity<ListDefinitionDTO> getListDefinition(
            @PathVariable Long id,
            @RequestParam(required = false) Long tenantId) {

        Long effectiveTenantId = tenantContext.resolveTenantId(tenantId);
        ListDefinitionDTO definition = listManagementService.getListDefinition(id, effectiveTenantId);
        return ResponseEntity.ok(definition);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/definitions")
    public ResponseEntity<ListDefinitionDTO> createListDefinition(
            @Valid @RequestBody ListDefinitionDTO dto,
            Principal principal) {

        // The tenant in the body is just as much a client parameter as a query parameter.
        dto.setTenantId(tenantContext.resolveTenantId(dto.getTenantId()));
        Long userId = getCurrentUserId(principal);
        ListDefinitionDTO created = listManagementService.createListDefinition(dto, userId);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/definitions/{id}")
    public ResponseEntity<ListDefinitionDTO> updateListDefinition(
            @PathVariable Long id,
            @Valid @RequestBody ListDefinitionDTO dto,
            Principal principal) {

        dto.setTenantId(tenantContext.resolveTenantId(dto.getTenantId()));
        Long userId = getCurrentUserId(principal);
        ListDefinitionDTO updated = listManagementService.updateListDefinition(id, dto, userId);
        return ResponseEntity.ok(updated);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/definitions/{id}")
    public ResponseEntity<Void> deleteListDefinition(
            @PathVariable Long id,
            @RequestParam(required = false) Long tenantId) {

        listManagementService.deleteListDefinition(id, tenantContext.resolveTenantId(tenantId));
        return ResponseEntity.noContent().build();
    }

    // Column Definition Endpoints
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/definitions/{listDefinitionId}/columns")
    public ResponseEntity<List<ColumnDefinitionDTO>> getColumnDefinitions(
            @PathVariable Long listDefinitionId) {
        
        List<ColumnDefinitionDTO> columns = listColumnService.getColumnDefinitions(listDefinitionId);
        return ResponseEntity.ok(columns);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/definitions/{listDefinitionId}/columns")
    public ResponseEntity<ColumnDefinitionDTO> createColumnDefinition(
            @PathVariable Long listDefinitionId,
            @Valid @RequestBody ColumnDefinitionDTO dto,
            Principal principal) {
        
        Long userId = getCurrentUserId(principal);
        ColumnDefinitionDTO created = listColumnService.createColumnDefinition(listDefinitionId, dto, userId);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/columns/{id}")
    public ResponseEntity<ColumnDefinitionDTO> updateColumnDefinition(
            @PathVariable Long id,
            @Valid @RequestBody ColumnDefinitionDTO dto,
            Principal principal) {
        
        Long userId = getCurrentUserId(principal);
        ColumnDefinitionDTO updated = listColumnService.updateColumnDefinition(id, dto, userId);
        return ResponseEntity.ok(updated);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/columns/{id}")
    public ResponseEntity<Void> deleteColumnDefinition(@PathVariable Long id) {
        listColumnService.deleteColumnDefinition(id);
        return ResponseEntity.noContent().build();
    }

    // List Entry Endpoints
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/definitions/{listDefinitionId}/entries")
    public ResponseEntity<Page<ListEntryDTO>> getListEntries(
            @PathVariable Long listDefinitionId,
            @RequestParam(required = false) Long tenantId,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {

        Long effectiveTenantId = tenantContext.resolveTenantId(tenantId);
        Pageable pageable = PageRequest.of(page, size);
        Page<ListEntryDTO> entries = listManagementService.getListEntries(listDefinitionId, effectiveTenantId, search, pageable);
        return ResponseEntity.ok(entries);
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/entries/{id}")
    public ResponseEntity<ListEntryDTO> getListEntry(
            @PathVariable Long id,
            @RequestParam(required = false) Long tenantId) {

        ListEntryDTO entry = listManagementService.getListEntry(id, tenantContext.resolveTenantId(tenantId));
        return ResponseEntity.ok(entry);
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @PostMapping("/entries")
    public ResponseEntity<ListEntryDTO> createListEntry(
            @Valid @RequestBody ListEntryDTO dto,
            Principal principal) {

        dto.setTenantId(tenantContext.resolveTenantId(dto.getTenantId()));
        Long userId = getCurrentUserId(principal);
        ListEntryDTO created = listManagementService.createListEntry(dto, userId);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @PutMapping("/entries/{id}")
    public ResponseEntity<ListEntryDTO> updateListEntry(
            @PathVariable Long id,
            @Valid @RequestBody ListEntryDTO dto,
            Principal principal) {

        dto.setTenantId(tenantContext.resolveTenantId(dto.getTenantId()));
        Long userId = getCurrentUserId(principal);
        ListEntryDTO updated = listManagementService.updateListEntry(id, dto, userId);
        return ResponseEntity.ok(updated);
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @DeleteMapping("/entries/{id}")
    public ResponseEntity<Void> deleteListEntry(
            @PathVariable Long id,
            @RequestParam(required = false) Long tenantId) {

        listManagementService.deleteListEntry(id, tenantContext.resolveTenantId(tenantId));
        return ResponseEntity.noContent().build();
    }

    // Utility method to get current user ID
    private Long getCurrentUserId(Principal principal) {
        if (principal == null) {
            throw new RuntimeException("User not authenticated");
        }
        
        // For now, return a default user ID. In a real application, you would extract this from the JWT token
        // or from the UserDetails in the security context
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof org.springframework.security.core.userdetails.UserDetails) {
            // Extract user ID from UserDetails - you might need to implement this based on your UserDetails implementation
            return 1L; // Placeholder
        }
        
        return 1L; // Default fallback - should be replaced with actual user extraction logic
    }

    // Declared before handleRuntimeException, otherwise a tenant violation would arrive as a 400 instead of a 403.
    // Exception handlers must NOT sit under the class-level role check, so the business message still gets returned.
    @PreAuthorize("permitAll()")
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<String> handleAccessDenied(AccessDeniedException e) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(e.getMessage());
    }

    @PreAuthorize("permitAll()")
    @ExceptionHandler(RuntimeException.class)
    public ResponseEntity<String> handleRuntimeException(RuntimeException e) {
        return ResponseEntity.badRequest().body(e.getMessage());
    }
}
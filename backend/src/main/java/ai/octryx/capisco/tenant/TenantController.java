package ai.octryx.capisco.tenant;

import ai.octryx.capisco.tenant.property.Property;
import ai.octryx.capisco.tenant.property.PropertyService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * A tenant as a selection field needs it: readable name for the display, {@code externalKey} as the
 * value.
 */
record VisibleTenantDTO(Long id, String name, String externalKey, Long parentId, boolean own) {
    static VisibleTenantDTO of(Tenant tenant, Long ownId) {
        return new VisibleTenantDTO(tenant.getId(), tenant.getName(),
                tenant.getExternalKey(), tenant.getParentId(),
                ownId != null && ownId.equals(tenant.getId()));
    }
}

// DTO to combine Tenant data with available Properties for the frontend form
class TenantFormDataDTO {
    public Tenant tenant; // Can be null for create form
    public List<Property> availableProperties;
    public List<Tenant> availableParentTenants; // For parent selection dropdown

    public TenantFormDataDTO(Tenant tenant, List<Property> availableProperties, List<Tenant> availableParentTenants) {
        this.tenant = tenant;
        this.availableProperties = availableProperties;
        this.availableParentTenants = availableParentTenants;
    }
}


/** Tenant administration. Basic rule ADMIN - the same rule the frontend applies to the route /tenants. */
@RestController
@RequestMapping("/api/tenants")
@PreAuthorize("hasRole('ADMIN')")
public class TenantController {

    private static final org.slf4j.Logger LOGGER =
            org.slf4j.LoggerFactory.getLogger(TenantController.class);

    private final TenantService tenantService;
    private final PropertyService propertyService; // To get properties for forms
    private final TenantContextService tenantContext;

    @Autowired
    public TenantController(TenantService tenantService, PropertyService propertyService,
                            TenantContextService tenantContext) {
        this.tenantService = tenantService;
        this.propertyService = propertyService;
        this.tenantContext = tenantContext;
    }

    @GetMapping
    public ResponseEntity<List<Tenant>> getAllTenants() {
        List<Tenant> tenants = tenantService.findAllTenants();
        return ResponseEntity.ok(tenants);
    }

    /**
     * The tenants the logged-in user may see: their own and the complete subtree below it -
     * independently of whether any data exists for a tenant at all.
     */
    @GetMapping("/visible")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<List<VisibleTenantDTO>> getVisibleTenants() {
        // An empty Optional means "no restriction" (ADMIN without an own
        // tenant) - then all tenants are visible.
        Collection<Tenant> visible = tenantContext.visibleTenants()
                .<Collection<Tenant>>map(tenantSet -> tenantSet)
                .orElseGet(tenantService::findAllTenants);

        // The own tenant is delivered along so that the UI can preselect its picker with it.
        Long ownId = tenantContext.getCurrentTenantId();

        List<VisibleTenantDTO> list = visible.stream()
                .map(tenant -> VisibleTenantDTO.of(tenant, ownId))
                .sorted(Comparator.comparing(VisibleTenantDTO::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
        return ResponseEntity.ok(list);
    }

    // Endpoint to get data needed for the create/edit form
    @GetMapping("/form-data")
    public ResponseEntity<TenantFormDataDTO> getTenantFormData(@RequestParam(required = false) Long tenantId) {
        Optional<Tenant> tenantOptional = Optional.empty();
        if (tenantId != null) {
            tenantOptional = tenantService.findTenantById(tenantId);
            if (tenantOptional.isEmpty()) {
                 return ResponseEntity.notFound().build(); // Tenant to edit not found
            }
        }

        List<Property> properties = propertyService.findAllPropertiesOrdered();
        List<Tenant> allTenants = tenantService.findAllTenants();

        // Exclude the current tenant (if editing) from the list of potential parents
        final Long currentTenantId = tenantId; // Need final variable for lambda
        List<Tenant> availableParents = allTenants.stream()
                .filter(t -> !t.getId().equals(currentTenantId))
                .toList();


        TenantFormDataDTO formData = new TenantFormDataDTO(tenantOptional.orElse(null), properties, availableParents);
        return ResponseEntity.ok(formData);
    }


    /**
     * What a child of this tenant would inherit, property by property, and from whom. The form
     * needs it to show the value behind "inherited".
     */
    @GetMapping("/{id}/resolved-values")
    public ResponseEntity<Map<Long, PropertyInheritance.Resolved>> getResolvedValues(@PathVariable Long id) {
        if (tenantService.findTenantById(id).isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(tenantService.resolvedValues(id));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Tenant> getTenantById(@PathVariable Long id) {
        return tenantService.findTenantById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<?> createTenant(@Valid @RequestBody Tenant tenant) {
         try {
            Tenant createdTenant = tenantService.createTenant(tenant);
            return new ResponseEntity<>(createdTenant, HttpStatus.CREATED);
        } catch (TenantKeyInUseException e) {
            return ResponseEntity.badRequest().body(keyInUseBody(e));
        } catch (IllegalArgumentException | jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("Error creating tenant: " + e.getMessage());
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateTenant(@PathVariable Long id, @Valid @RequestBody Tenant tenantDetails) {
        try {
            Tenant updatedTenant = tenantService.updateTenant(id, tenantDetails);
            return ResponseEntity.ok(updatedTenant);
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (TenantKeyInUseException e) {
            return ResponseEntity.badRequest().body(keyInUseBody(e));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("Error updating tenant: " + e.getMessage());
        }
    }

    /**
     * The taken key as a KEY together with the two values, not as a sentence.
     * The sentence is built by the UI - the user's language is known there.
     */
    private static Map<String, String> keyInUseBody(TenantKeyInUseException e) {
        Map<String, String> body = new HashMap<>();
        body.put("error", e.getKey());
        body.put("value", e.getValue());
        body.put("tenant", e.getOtherTenant());
        if (e.getProperty() != null) {
            body.put("property", e.getProperty());
        }
        return body;
    }

    /** Deletes a tenant, or says what is still pointing at it. */
    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteTenant(@PathVariable Long id) {
         try {
            tenantService.deleteTenant(id);
            return ResponseEntity.noContent().build();
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (TenantInUseException e) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "tenant.stillInUse", "references", e.getReferences()));
        } catch (Exception e) {
            LOGGER.error("Tenant {} could not be deleted", id, e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "tenant.deleteFailed"));
        }
    }
}

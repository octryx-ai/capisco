package ai.octryx.capisco.tenant;

import ai.octryx.capisco.tenant.property.Property;
import ai.octryx.capisco.tenant.property.PropertyRepository;
import ai.octryx.capisco.tenant.property.TenantPropertyValueCodec;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class TenantService {

    private final TenantRepository tenantRepository;
    private final PropertyRepository propertyRepository; // Needed to validate property IDs
    private final TenantReferenceService references;
    /** What still points at a tenant - asked before one is deleted. */
    private final TenantReferences referencesToTenant;

    @Autowired
    public TenantService(TenantRepository tenantRepository, PropertyRepository propertyRepository,
                         TenantReferenceService references, TenantReferences referencesToTenant) {
        this.tenantRepository = tenantRepository;
        this.propertyRepository = propertyRepository;
        this.references = references;
        this.referencesToTenant = referencesToTenant;
    }

    /** Keeps the values of tenant-key properties unique (see TenantKeyUniqueness). */
    private TenantKeyUniqueness keyUniqueness;

    @Autowired(required = false)
    public void setKeyUniqueness(TenantKeyUniqueness keyUniqueness) {
        this.keyUniqueness = keyUniqueness;
    }

    @Transactional(readOnly = true)
    public List<Tenant> findAllTenants() {
        // Consider adding sorting if needed, e.g., by name
        return tenantRepository.findAll();
    }

    @Transactional(readOnly = true)
    public Optional<Tenant> findTenantById(Long id) {
        return tenantRepository.findById(id);
    }

    /** What this tenant holds once its parents are taken into account. */
    @Transactional(readOnly = true)
    public Map<Long, PropertyInheritance.Resolved> resolvedValues(Long tenantId) {
        Map<Long, PropertyInheritance.Row> byId = new HashMap<>();
        for (Tenant tenant : tenantRepository.findAll()) {
            byId.put(tenant.getId(), new PropertyInheritance.Row(tenant.getId(), tenant.getName(),
                    tenant.getParentId(), Map.copyOf(tenant.getPropertyValues())));
        }
        return PropertyInheritance.resolve(tenantId, byId);
    }

    @Transactional
    public Tenant createTenant(Tenant tenant) {
        if (tenantRepository.existsByName(tenant.getName())) {
            throw new IllegalArgumentException("Tenant with name '" + tenant.getName() + "' already exists.");
        }
        validateParentId(tenant.getParentId(), null); // Ensure parent exists and is not self
        validatePropertyValues(tenant.getPropertyValues());
        /* The reference is counted, not typed. */
        if (blankAsNull(tenant.getExternalKey()) == null) {
            tenant.setExternalKey(String.valueOf(references.next()));
        }
        checkKeys(tenant, null);
        return tenantRepository.save(tenant);
    }

    @Transactional
    public Tenant updateTenant(Long id, Tenant tenantDetails) {
        Tenant existingTenant = tenantRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Tenant not found with id: " + id));

        // Check for name conflict
        Optional<Tenant> conflictingTenant = tenantRepository.findByNameAndIdNot(tenantDetails.getName(), id);
        if (conflictingTenant.isPresent()) {
            throw new IllegalArgumentException("Another tenant with name '" + tenantDetails.getName() + "' already exists.");
        }

        validateParentId(tenantDetails.getParentId(), id); // Ensure parent exists and is not self or child
        validatePropertyValues(tenantDetails.getPropertyValues());
        checkKeys(tenantDetails, existingTenant);

        existingTenant.setName(tenantDetails.getName());
        existingTenant.setParentId(tenantDetails.getParentId());
        // The value under which the tenant appears in the connected data - without it the tenant
        // separation does not take effect for it.
        existingTenant.setExternalKey(tenantDetails.getExternalKey());
        existingTenant.setPropertyValues(tenantDetails.getPropertyValues()); // Replace existing properties

        return tenantRepository.save(existingTenant);
    }

    /** Do not hand out a key twice; a check rather than a constraint, because imported data already holds duplicates. */
    private void checkKeys(Tenant incoming, Tenant existingRule) {
        Long ownId = existingRule != null ? existingRule.getId() : null;
        // The same for a tenant property that a data source uses as tenant key.
        if (keyUniqueness != null) {
            keyUniqueness.checkTenantValues(incoming, existingRule);
        }

        String dataId = blankAsNull(incoming.getExternalKey());
        boolean dataIdChanged = existingRule == null
                || !java.util.Objects.equals(dataId, blankAsNull(existingRule.getExternalKey()));
        if (dataId != null && dataIdChanged) {
            for (Tenant t : tenantRepository.findAll()) {
                if (t.getId().equals(ownId)) continue;
                if (dataId.equals(blankAsNull(t.getExternalKey()))) {
                    throw new TenantKeyInUseException("tenant.duplicateDataId", dataId, t.getName());
                }
            }
        }
    }

    /** An empty field is "no key", not the key "". */
    private static String blankAsNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    @Transactional
    public void deleteTenant(Long id) {
        Tenant tenantToDelete = tenantRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Tenant not found with id: " + id));

        /* Asked before anything is written. */
        Map<String, Integer> blocking = referencesToTenant.blocking(id);
        if (!blocking.isEmpty()) {
            throw new TenantInUseException(blocking);
        }

        // Handle child tenants: Set their parentId to null
        List<Tenant> childTenants = tenantRepository.findByParentId(id);
        for (Tenant child : childTenants) {
            child.setParentId(null);
            tenantRepository.save(child);
        }

        tenantRepository.delete(tenantToDelete);
    }

    private void validateParentId(Long parentId, Long currentTenantId) {
        if (parentId != null) {
            // Check if parent exists
            if (!tenantRepository.existsById(parentId)) {
                throw new EntityNotFoundException("Parent tenant with id " + parentId + " not found.");
            }
            // Check if setting parent to self
            if (parentId.equals(currentTenantId)) {
                throw new IllegalArgumentException("Tenant cannot be its own parent.");
            }
        }
    }

     /** Checks every value against its property and brings it into stored form. Empty text is kept. */
    private void validatePropertyValues(Map<Long, String> propertyValues) {
        if (propertyValues == null || propertyValues.isEmpty()) {
            return;
        }
        propertyValues.values().removeIf(java.util.Objects::isNull);

        Map<Long, Property> known = propertyRepository.findAll().stream()
                .collect(Collectors.toMap(Property::getId, p -> p));

        for (Map.Entry<Long, String> entry : propertyValues.entrySet()) {
            Property property = known.get(entry.getKey());
            if (property == null) {
                throw new IllegalArgumentException(
                        "Invalid property ID found in property values: " + entry.getKey());
            }
            entry.setValue(checkedValue(property, entry.getValue()));
        }
    }

    /**
     * One value in stored form, checked exactly as on save (also used by the workflow node
     * tenantPropertyNode for its dry run). Empty text stays the "explicitly empty" state.
     */
    public static String checkedValue(Property property, String raw) {
        try {
            return TenantPropertyValueCodec.normalise(raw, property.getCardinality());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException(
                    "Value for property '" + property.getName() + "': " + e.getMessage(), e);
        }
    }
}

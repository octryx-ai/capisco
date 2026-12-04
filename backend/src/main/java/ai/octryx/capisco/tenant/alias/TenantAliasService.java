package ai.octryx.capisco.tenant.alias;

import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.tenant.property.Property;
import ai.octryx.capisco.tenant.property.PropertyRepository;
import ai.octryx.capisco.tenant.property.TenantPropertyValueCodec;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Creating, changing and removing the names a tenant is addressed by. */
@Service
public class TenantAliasService {

    private final TenantAliasRepository aliases;
    private final TenantRepository tenants;
    private final PropertyRepository properties;

    public TenantAliasService(TenantAliasRepository aliases, TenantRepository tenants,
                              PropertyRepository properties) {
        this.aliases = aliases;
        this.tenants = tenants;
        this.properties = properties;
    }

    @Transactional(readOnly = true)
    public List<TenantAlias> forTenant(Long tenantId) {
        return aliases.findByTenantIdOrderByAliasKeyAsc(tenantId);
    }

    @Transactional(readOnly = true)
    public List<TenantAlias> all() {
        return aliases.findAll();
    }

    @Transactional
    public TenantAlias create(Long tenantId, TenantAlias incoming) {
        if (!tenants.existsById(tenantId)) {
            throw new EntityNotFoundException("Tenant not found with id: " + tenantId);
        }
        String key = key(incoming.getAliasKey());
        if (aliases.existsByAliasKey(key)) {
            throw new AliasKeyInUseException(key, ownerOf(key));
        }
        incoming.setTenantId(tenantId);
        incoming.setAliasKey(key);
        validateValues(incoming.getPropertyValues());
        return aliases.save(incoming);
    }

    @Transactional
    public TenantAlias update(Long id, TenantAlias incoming) {
        TenantAlias existing = aliases.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Alias not found with id: " + id));
        String key = key(incoming.getAliasKey());
        if (!key.equals(existing.getAliasKey())) {
            /* The key is what arrives with an incoming record. */
            if (aliases.existsByAliasKey(key)) {
                throw new AliasKeyInUseException(key, ownerOf(key));
            }
            existing.setAliasKey(key);
        }
        if (incoming.getTenantId() != null && !incoming.getTenantId().equals(existing.getTenantId())) {
            if (!tenants.existsById(incoming.getTenantId())) {
                throw new EntityNotFoundException("Tenant not found with id: " + incoming.getTenantId());
            }
            existing.setTenantId(incoming.getTenantId());
        }
        validateValues(incoming.getPropertyValues());
        existing.setPropertyValues(incoming.getPropertyValues());
        return aliases.save(existing);
    }

    @Transactional
    public void delete(Long id) {
        if (!aliases.existsById(id)) {
            throw new EntityNotFoundException("Alias not found with id: " + id);
        }
        aliases.deleteById(id);
    }

    private String ownerOf(String key) {
        return aliases.findByAliasKey(key)
                .flatMap(alias -> tenants.findById(alias.getTenantId()))
                .map(tenant -> tenant.getName())
                .orElse("");
    }

    private static String key(String raw) {
        String key = raw == null ? "" : raw.trim();
        if (key.isEmpty()) {
            throw new IllegalArgumentException("An alias needs the id that arrives with an incoming record.");
        }
        return key;
    }

    /**
     * The same rules as for a tenant's own values: an unknown property is
     * refused, empty text is kept because it is the "does not apply here"
     * state, and a list is brought into its stored form.
     */
    /**
     * One alias value in stored form, checked as on save (also used by the workflow node
     * tenantPropertyNode for its dry run).
     */
    public static String checkedValue(Property property, String raw) {
        try {
            return TenantPropertyValueCodec.normalise(raw, property.getCardinality());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Value for property '" + property.getName() + "': " + e.getMessage(), e);
        }
    }

    private void validateValues(Map<Long, String> values) {
        if (values == null || values.isEmpty()) {
            return;
        }
        values.values().removeIf(java.util.Objects::isNull);
        for (Map.Entry<Long, String> entry : values.entrySet()) {
            Optional<Property> property = properties.findById(entry.getKey());
            if (property.isEmpty()) {
                throw new IllegalArgumentException("Unknown property id: " + entry.getKey());
            }
            String value = checkedValue(property.get(), entry.getValue());
            entry.setValue(value);
        }
    }
}

package ai.octryx.capisco.tenant;

import ai.octryx.capisco.tenant.property.PropertyRepository;
import ai.octryx.capisco.tenant.property.TenantPropertyValueCodec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.LinkedHashSet;
import java.util.Set;
import java.util.stream.Collectors;

/** Maps visible tenants to the key values a data source carries (data id or a tenant property). */
final class VisibleTenantKeyLookup {

    private static final Logger log = LoggerFactory.getLogger(VisibleTenantKeyLookup.class);

    private final TenantRepository tenantRepository;
    /** Null knows no property, so property-keyed sources match no tenant (fail closed). */
    private final PropertyRepository propertyRepository;

    VisibleTenantKeyLookup(TenantRepository tenantRepository, PropertyRepository propertyRepository) {
        this.tenantRepository = tenantRepository;
        this.propertyRepository = propertyRepository;
    }

    /** The key values of the visible tenants; tenants without a value contribute nothing. */
    Set<String> keysOf(Set<Tenant> visible, TenantKeyKind keyKind) {
        if (keyKind.isDataId()) {
            return visible.stream()
                    .map(Tenant::getExternalKey)
                    .filter(key -> key != null && !key.isBlank())
                    .collect(Collectors.toCollection(LinkedHashSet::new));
        }
        Long propertyId = keyProperty(keyKind);
        if (propertyId == null) {
            return new LinkedHashSet<>();
        }
        // A value several tenants hold is nobody's key; matching it would leak rows between them.
        Set<String> shared = TenantKeyUniqueness.shared(tenantRepository.findAll(), propertyId).keySet();
        if (!shared.isEmpty()) {
            log.warn("Tenant key property '{}' holds {} value(s) shared by several tenants - those match no tenant",
                    keyKind.propertyKey(), shared.size());
        }
        return visible.stream()
                .map(tenant -> tenant.getPropertyValues().get(propertyId))
                .filter(value -> value != null && !value.isBlank())
                .filter(value -> !shared.contains(value.trim()))
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    /** The id of the single-valued property a key kind names, or null when it cannot serve as a key. */
    private Long keyProperty(TenantKeyKind kind) {
        if (!kind.isProperty()) {
            log.warn("Tenant key kind {} cannot be read - the source matches no tenant", kind);
            return null;
        }
        if (propertyRepository == null) {
            return null;
        }
        var property = propertyRepository.findByKey(kind.propertyKey()).orElse(null);
        if (property == null) {
            log.warn("Tenant key property '{}' is not defined - the source matches no tenant",
                    kind.propertyKey());
            return null;
        }
        if (!TenantPropertyValueCodec.ONE.equals(property.getCardinality())) {
            log.warn("Tenant key property '{}' holds several values - the source matches no tenant",
                    kind.propertyKey());
            return null;
        }
        return property.getId();
    }
}

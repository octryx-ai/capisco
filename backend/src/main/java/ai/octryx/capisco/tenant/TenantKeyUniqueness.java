package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.tenant.property.Property;
import ai.octryx.capisco.tenant.property.PropertyRepository;
import ai.octryx.capisco.tenant.property.TenantPropertyValueCodec;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/** A tenant property that serves as a tenant key must hold a different value for every tenant. */
@Component
public class TenantKeyUniqueness {

    private final TenantRepository tenants;
    private final PropertyRepository properties;
    private final DataSourceRepository sources;
    private final TenantTableRuleRepository rules;

    public TenantKeyUniqueness(TenantRepository tenants, PropertyRepository properties,
                               DataSourceRepository sources, TenantTableRuleRepository rules) {
        this.tenants = tenants;
        this.properties = properties;
        this.sources = sources;
        this.rules = rules;
    }

    /**
     * The values of one property that more than one tenant holds as its own value,
     * each with the names of those tenants.
     */
    public static Map<String, List<String>> shared(Collection<Tenant> all, Long propertyId) {
        Map<String, List<String>> holders = new LinkedHashMap<>();
        for (Tenant t : all) {
            String value = trimmed(t.getPropertyValues().get(propertyId));
            if (value != null) {
                holders.computeIfAbsent(value, v -> new ArrayList<>()).add(t.getName());
            }
        }
        holders.values().removeIf(names -> names.size() < 2);
        return holders;
    }

    /** The keys of the tenant properties that a data source or a tenant table rule uses as tenant key. */
    @Transactional(readOnly = true)
    public Set<String> keyPropertiesInUse() {
        Set<String> keys = new LinkedHashSet<>();
        for (DataSource s : sources.findAll()) {
            TenantKeyKind kind = TenantKeyKind.from(s.getTenantKeyKind(), s.getTenantKeyProperty());
            if (kind.isProperty()) keys.add(kind.propertyKey());
        }
        for (TenantTableRule r : rules.findAll()) {
            TenantKeyKind kind = TenantKeyKind.from(r.getParentKeyKind(), r.getParentKeyProperty());
            if (kind.isProperty()) keys.add(kind.propertyKey());
        }
        return keys;
    }

    /**
     * Before a data source or rule starts to use {@code propertyKey} as tenant key.
     *
     * @throws IllegalArgumentException when a value of the property is held by several tenants
     */
    @Transactional(readOnly = true)
    public void requireUniqueValues(String propertyKey) {
        Property property = properties.findByKey(propertyKey).orElse(null);
        if (property == null) {
            return; // refused elsewhere (TenantKeyKind.check) - nothing to compare
        }
        Map<String, List<String>> shared = shared(tenants.findAll(), property.getId());
        if (!shared.isEmpty()) {
            var first = shared.entrySet().iterator().next();
            throw new IllegalArgumentException("The tenant property '" + propertyKey + "' cannot be the tenant key:"
                    + " the value '" + first.getKey() + "' is held by the tenants " + String.join(", ", first.getValue())
                    + (shared.size() > 1 ? " (and " + (shared.size() - 1) + " more shared value(s))" : "")
                    + ". Two tenants under one key would each see the other's rows - give every tenant its own value first.");
        }
    }

    /** Before a tenant is saved: its own values of the properties used as tenant key must be its own. */
    @Transactional(readOnly = true)
    public void checkTenantValues(Tenant incoming, Tenant existing) {
        if (incoming.getPropertyValues() == null || incoming.getPropertyValues().isEmpty()) {
            return;
        }
        Set<String> inUse = keyPropertiesInUse();
        if (inUse.isEmpty()) {
            return;
        }
        Long ownId = existing != null ? existing.getId() : null;
        List<Tenant> all = null;
        for (String key : inUse) {
            Property property = properties.findByKey(key).orElse(null);
            if (property == null || !TenantPropertyValueCodec.ONE.equals(property.getCardinality())) {
                continue;
            }
            String value = trimmed(incoming.getPropertyValues().get(property.getId()));
            if (value == null) {
                continue;
            }
            String before = existing != null ? trimmed(existing.getPropertyValues().get(property.getId())) : null;
            if (value.equals(before)) {
                continue;
            }
            if (all == null) {
                all = tenants.findAll();
            }
            for (Tenant other : all) {
                if (Objects.equals(other.getId(), ownId)) continue;
                if (value.equals(trimmed(other.getPropertyValues().get(property.getId())))) {
                    throw new TenantKeyInUseException("tenant.duplicatePropertyKey", value, other.getName(), key);
                }
            }
        }
    }

    static String trimmed(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}

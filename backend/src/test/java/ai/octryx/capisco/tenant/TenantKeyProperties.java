package ai.octryx.capisco.tenant;

import ai.octryx.capisco.tenant.property.Property;
import ai.octryx.capisco.tenant.property.PropertyRepository;
import ai.octryx.capisco.tenant.property.TenantPropertyValueCodec;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * Test support: tenant property definitions for sources whose tenant column
 * carries a property value ({@link TenantKeyKind#property(String)}).
 */
public final class TenantKeyProperties {

    /** A single-valued property: the number another system gives the tenant. */
    public static final String PARTNER_ID = "partner_id";
    public static final long PARTNER_ID_PROPERTY = 900L;

    /** A list-valued property - not usable as a key. */
    public static final String REGIONS = "regions";
    public static final long REGIONS_PROPERTY = 901L;

    private TenantKeyProperties() {
    }

    public static Property property(long id, String key, String cardinality) {
        Property p = new Property();
        p.setId(id);
        p.setKey(key);
        p.setName(key);
        p.setType("string");
        p.setCardinality(cardinality);
        return p;
    }

    /** {@link #PARTNER_ID} (one value) and {@link #REGIONS} (several values). */
    public static PropertyRepository defined() {
        return repository(property(PARTNER_ID_PROPERTY, PARTNER_ID, TenantPropertyValueCodec.ONE),
                property(REGIONS_PROPERTY, REGIONS, TenantPropertyValueCodec.MANY));
    }

    /** Answers findByKey / existsByKey / findAll over the given definitions. */
    public static PropertyRepository repository(Property... defined) {
        List<Property> all = List.of(defined);
        return (PropertyRepository) Proxy.newProxyInstance(
                TenantKeyProperties.class.getClassLoader(), new Class<?>[]{PropertyRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findByKey" -> all.stream().filter(p -> p.getKey().equals(args[0])).findFirst();
                    case "existsByKey" -> all.stream().anyMatch(p -> p.getKey().equals(args[0]));
                    case "findAll", "findAllByOrderByDisplayOrderAsc" -> all;
                    case "hashCode" -> System.identityHashCode(proxy);
                    case "equals" -> proxy == args[0];
                    case "toString" -> "PropertyRepository" + all;
                    default -> standard(method.getReturnType());
                });
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }
}

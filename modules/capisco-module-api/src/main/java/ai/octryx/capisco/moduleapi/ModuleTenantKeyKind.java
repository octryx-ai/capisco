package ai.octryx.capisco.moduleapi;

import java.util.Objects;
import java.util.regex.Pattern;

/**
 * Which value a stored tenant value is: {@link #PLATFORM_ID} (the tenant's data id) or {@link #property(String)} (the tenant's own value of that property).
 * Fails closed: unknown, list-valued or missing property values contribute nothing, and are not inherited.
 */
public final class ModuleTenantKeyKind {

    private static final Pattern KEY = Pattern.compile("[a-z][a-z0-9_]{0,63}");

    /** The tenant's data id - the normal case. */
    public static final ModuleTenantKeyKind PLATFORM_ID = new ModuleTenantKeyKind(null);

    private final String propertyKey;

    private ModuleTenantKeyKind(String propertyKey) {
        this.propertyKey = propertyKey;
    }

    /**
     * The value of the tenant property with this key.
     *
     * @throws IllegalArgumentException when the text is not a valid property key
     */
    public static ModuleTenantKeyKind property(String propertyKey) {
        String key = propertyKey == null ? "" : propertyKey.trim();
        if (!KEY.matcher(key).matches()) {
            throw new IllegalArgumentException("Not a tenant property key: '" + propertyKey + "'");
        }
        return new ModuleTenantKeyKind(key);
    }

    public boolean isProperty() {
        return propertyKey != null;
    }

    /** The property key for a property kind, otherwise null. */
    public String propertyKey() {
        return propertyKey;
    }

    @Override
    public boolean equals(Object o) {
        return o instanceof ModuleTenantKeyKind other && Objects.equals(propertyKey, other.propertyKey);
    }

    @Override
    public int hashCode() {
        return Objects.hashCode(propertyKey);
    }

    @Override
    public String toString() {
        return propertyKey == null ? "PLATFORM_ID" : "PROPERTY:" + propertyKey;
    }
}

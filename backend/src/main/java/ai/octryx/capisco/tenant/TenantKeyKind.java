package ai.octryx.capisco.tenant;

import ai.octryx.capisco.tenant.property.TenantPropertyValueCodec;

import java.util.Locale;
import java.util.Objects;
import java.util.function.Predicate;

/** Under WHICH value a tenant appears in the data of a source. */
public final class TenantKeyKind {

    /** The stored word for {@link #DATA_ID}. */
    public static final String DATA_ID_NAME = "DATA_ID";

    /** The stored word for a property kind; the property key is stored beside it. */
    public static final String PROPERTY_NAME = "PROPERTY";

    /** Stored on a data source in the same field, but not a key kind: the source holds no tenant data. */
    public static final String NO_TENANT_NAME = "NO_TENANT";

    /** The tenant's data id ({@code Tenant.externalKey}) - the normal case. */
    public static final TenantKeyKind DATA_ID = new TenantKeyKind(DATA_ID_NAME, null);

    /** A stored kind that cannot be read: matches no tenant (fail closed). */
    public static final TenantKeyKind UNREADABLE = new TenantKeyKind("UNREADABLE", null);

    private final String name;
    private final String propertyKey;

    private TenantKeyKind(String name, String propertyKey) {
        this.name = name;
        this.propertyKey = propertyKey;
    }

    /**
     * The value of the tenant property with this key.
     *
     * @throws IllegalArgumentException when the text is not a valid property key
     */
    public static TenantKeyKind property(String propertyKey) {
        String key = propertyKey == null ? "" : propertyKey.trim();
        if (!TenantPropertyValueCodec.KEY.matcher(key).matches()) {
            throw new IllegalArgumentException("Not a tenant property key: '" + propertyKey + "'");
        }
        return new TenantKeyKind(PROPERTY_NAME, key);
    }

    /** Read from the data source (or tenant table rule). */
    public static TenantKeyKind from(String kind, String propertyKey) {
        if (kind == null || kind.isBlank()) {
            return DATA_ID;
        }
        String word = kind.trim().toUpperCase(Locale.ROOT);
        if (DATA_ID_NAME.equals(word) || NO_TENANT_NAME.equals(word)) {
            return DATA_ID;
        }
        if (PROPERTY_NAME.equals(word)) {
            try {
                return property(propertyKey);
            } catch (IllegalArgumentException missingOrMalformed) {
                return UNREADABLE;
            }
        }
        return UNREADABLE;
    }

    /**
     * Refuses a configuration that would be read as {@link #UNREADABLE} - at save time, with a
     * clear message, rather than as an empty result later.
     */
    public static void check(String kind, String propertyKey, Predicate<String> propertyExists) {
        TenantKeyKind read = from(kind, propertyKey);
        if (read == UNREADABLE) {
            throw new IllegalArgumentException(PROPERTY_NAME.equalsIgnoreCase(Objects.toString(kind, "").trim())
                    ? "The tenant key kind PROPERTY needs the key of a tenant property."
                    : "Unknown tenant key kind '" + kind + "' - allowed are DATA_ID, PROPERTY"
                            + " (with a tenant property) or NO_TENANT.");
        }
        if (read.isProperty() && propertyExists != null && !propertyExists.test(read.propertyKey())) {
            throw new IllegalArgumentException("There is no tenant property with the key '"
                    + read.propertyKey() + "'.");
        }
    }

    /** The stored word ({@code DATA_ID}, {@code PROPERTY}, or {@code UNREADABLE}). */
    public String name() {
        return name;
    }

    public boolean isDataId() {
        return this == DATA_ID;
    }

    public boolean isProperty() {
        return propertyKey != null;
    }

    /** The key of the tenant property for a {@code PROPERTY} kind, otherwise null. */
    public String propertyKey() {
        return propertyKey;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof TenantKeyKind other)) return false;
        return name.equals(other.name) && Objects.equals(propertyKey, other.propertyKey);
    }

    @Override
    public int hashCode() {
        return Objects.hash(name, propertyKey);
    }

    @Override
    public String toString() {
        return propertyKey == null ? name : name + ":" + propertyKey;
    }
}

package ai.octryx.capisco.tenant;

/** Another tenant already carries this key. */
public class TenantKeyInUseException extends RuntimeException {

    private final String key;
    private final String value;
    private final String otherTenant;
    /** The tenant property the value belongs to; null for the data id. */
    private final String property;

    public TenantKeyInUseException(String key, String value, String otherTenant) {
        this(key, value, otherTenant, null);
    }

    public TenantKeyInUseException(String key, String value, String otherTenant, String property) {
        super(key + " " + value + " -> " + otherTenant + (property != null ? " (" + property + ")" : ""));
        this.key = key;
        this.value = value;
        this.otherTenant = otherTenant;
        this.property = property;
    }

    public String getProperty() {
        return property;
    }

    public String getKey() {
        return key;
    }

    public String getValue() {
        return value;
    }

    public String getOtherTenant() {
        return otherTenant;
    }
}

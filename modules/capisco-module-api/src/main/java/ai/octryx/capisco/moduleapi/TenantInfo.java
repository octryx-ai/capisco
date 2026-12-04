package ai.octryx.capisco.moduleapi;

import java.util.Map;

/**
 * A tenant as a module sees it: a row id here and a key in the business data ({@link #getExternalKey()}). Any other
 * system's number for the tenant is a tenant property in {@link #getPropertyValues()}.
 */
public class TenantInfo {
    private final Long id;
    private final String name;
    private final Long parentId;
    private final Map<Long, String> propertyValues;
    private final String externalKey;

    public TenantInfo(Long id, String name, Long parentId, Map<Long, String> propertyValues) {
        this(id, name, parentId, propertyValues, null);
    }

    public TenantInfo(Long id, String name, Long parentId, Map<Long, String> propertyValues,
                      String externalKey) {
        this.id = id;
        this.name = name;
        this.parentId = parentId;
        this.propertyValues = propertyValues;
        this.externalKey = externalKey;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public Long getParentId() { return parentId; }

    /** The tenant's own property values by property id (no inheritance applied). */
    public Map<Long, String> getPropertyValues() { return propertyValues; }

    /**
     * The key business rows and most datasets are keyed by ({@code ModuleTenantKeyKind.PLATFORM_ID}), never the row
     * id, so filtering data by the row id can match another tenant's rows. Null when the tenant has no key in the data.
     */
    public String getExternalKey() { return externalKey; }
}

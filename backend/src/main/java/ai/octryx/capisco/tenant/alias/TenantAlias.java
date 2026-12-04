package ai.octryx.capisco.tenant.alias;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.HashMap;
import java.util.Map;

/** A name a tenant is addressed by from outside, with configuration of its own. */
@Entity
@Table(name = "tenant_aliases")
public class TenantAlias {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /**
     * The tenant this alias speaks for. Never null in the table - an alias without a tenant would
     * be a name that enriches nothing.
     */
    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    /**
     * The id that arrives with an incoming record, exactly as it is sent - unique
     * across the installation, because two tenants answering to one name means
     * one of them silently gets the other's configuration.
     */
    @NotBlank
    @Size(max = 64)
    @Column(name = "alias_key", nullable = false, unique = true, length = 64)
    private String aliasKey;

    /** What this alias holds itself; everything absent is inherited. */
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "tenant_alias_property_values",
                     joinColumns = @JoinColumn(name = "alias_id"))
    @MapKeyColumn(name = "property_id")
    @Column(name = "property_value", length = 1024)
    private Map<Long, String> propertyValues = new HashMap<>();

    public TenantAlias() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getTenantId() {
        return tenantId;
    }

    public void setTenantId(Long tenantId) {
        this.tenantId = tenantId;
    }

    public String getAliasKey() {
        return aliasKey;
    }

    public void setAliasKey(String aliasKey) {
        this.aliasKey = aliasKey;
    }

    public Map<Long, String> getPropertyValues() {
        return propertyValues;
    }

    public void setPropertyValues(Map<Long, String> propertyValues) {
        this.propertyValues = propertyValues == null ? new HashMap<>() : propertyValues;
    }
}

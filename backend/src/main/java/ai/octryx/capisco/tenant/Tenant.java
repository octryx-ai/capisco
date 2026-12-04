package ai.octryx.capisco.tenant;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "tenants")
public class Tenant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 100)
    @Column(unique = true, nullable = false)
    private String name;

    @Column(name = "parent_id")
    private Long parentId; // ID of the parent tenant, null if it's a main tenant

    /** The value under which this tenant appears in the connected data. */
    @Column(name = "external_key", length = 64)
    private String externalKey;

    @ElementCollection(fetch = FetchType.EAGER) // Fetch properties eagerly
    @CollectionTable(name = "tenant_property_values",
                     joinColumns = @JoinColumn(name = "tenant_id"))
    @MapKeyColumn(name = "property_id") // Key is the Property ID
    @Column(name = "property_value", length = 1024) // Store value as String
    private Map<Long, String> propertyValues = new HashMap<>();

    // Constructors
    public Tenant() {
    }

    public Tenant(String name, Long parentId) {
        this.name = name;
        this.parentId = parentId;
    }

    // Getters and Setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public Long getParentId() {
        return parentId;
    }

    public String getExternalKey() {
        return externalKey;
    }

    public void setExternalKey(String externalKey) {
        this.externalKey = externalKey;
    }

    public void setParentId(Long parentId) {
        this.parentId = parentId;
    }

    public Map<Long, String> getPropertyValues() {
        return propertyValues;
    }

    public void setPropertyValues(Map<Long, String> propertyValues) {
        this.propertyValues = propertyValues != null ? propertyValues : new HashMap<>();
    }

    // equals and hashCode based on id
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Tenant tenant = (Tenant) o;
        return id != null ? id.equals(tenant.id) : tenant.id == null;
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}

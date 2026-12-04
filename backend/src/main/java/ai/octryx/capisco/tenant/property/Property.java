package ai.octryx.capisco.tenant.property;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@Entity
@Table(name = "tenant_properties")
public class Property {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 100)
    @Column(unique = true, nullable = false)
    private String name;

    @NotBlank
    @Size(max = 50)
    @Column(nullable = false)
    private String type; // e.g., "string", "text", "number", "date", "boolean", "select"

    /** What consumers bind to - the name is for people and may change. */
    @Size(max = 64)
    @Column(name = "property_key", unique = true, length = 64)
    private String key;

    /**
     * {@code one} or {@code many} - see {@link TenantPropertyValueCodec}. Refused as a
     * change once any tenant holds a value, because the same stored text would
     * then be read differently.
     */
    @Size(max = 8)
    @Column(name = "cardinality", length = 8)
    private String cardinality = TenantPropertyValueCodec.ONE;

    @NotNull
    @Column(nullable = false)
    private boolean required = false;

    @NotNull
    @Column(name = "display_order", nullable = false)
    private Integer displayOrder = 0; // For ordering fields in UI

    /* The only constructor on purpose. */
    public Property() {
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

    public String getType() {
        return type;
    }

    public String getKey() {
        return key;
    }

    public void setKey(String key) {
        this.key = key;
    }

    /** Never null to callers: a row written before the column existed is single-valued. */
    public String getCardinality() {
        return cardinality == null ? TenantPropertyValueCodec.ONE : cardinality;
    }

    public void setCardinality(String cardinality) {
        this.cardinality = cardinality;
    }

    public void setType(String type) {
        this.type = type;
    }

    public boolean isRequired() {
        return required;
    }

    public void setRequired(boolean required) {
        this.required = required;
    }

    public Integer getDisplayOrder() {
        return displayOrder;
    }

    public void setDisplayOrder(Integer displayOrder) {
        this.displayOrder = displayOrder;
    }

    // equals and hashCode based on id
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Property property = (Property) o;
        return id != null ? id.equals(property.id) : property.id == null;
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}

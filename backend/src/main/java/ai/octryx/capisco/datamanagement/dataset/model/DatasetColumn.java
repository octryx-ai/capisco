package ai.octryx.capisco.datamanagement.dataset.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

@Entity
@Table(name = "dataset_columns")
public class DatasetColumn {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "dataset_id", nullable = false)
    private Dataset dataset;

    @NotBlank
    private String name;
    
    private String displayName;
    
    private String description;
    
    private String dataType;
    
    @NotNull
    private boolean active = true;
    
    private Integer displayOrder;

    /**
     * Chart semantics: time, text, number or boolean - see FieldType. Empty = read from dataType.
     */
    @Column(name = "semantic_type", length = 16)
    private String semanticType;

    /**
     * Marks the field personal for charts in addition to the privacy decisions (it can only be counted). It cannot
     * make a field the privacy decisions classify personal readable again.
     */
    @Column(name = "personal")
    private Boolean personal;

    /** Display hint for the chart builder (integer, decimal:2, percent, currency:EUR ...). */
    @Column(name = "format", length = 64)
    private String format;

    public String getSemanticType() { return semanticType; }
    public void setSemanticType(String semanticType) { this.semanticType = semanticType; }
    public Boolean getPersonal() { return personal; }
    public void setPersonal(Boolean personal) { this.personal = personal; }
    public String getFormat() { return format; }
    public void setFormat(String format) { this.format = format; }

    // Constructors, getters, and setters
    public DatasetColumn() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Dataset getDataset() {
        return dataset;
    }

    public void setDataset(Dataset dataset) {
        this.dataset = dataset;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDisplayName() {
        return displayName;
    }

    public void setDisplayName(String displayName) {
        this.displayName = displayName;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getDataType() {
        return dataType;
    }

    public void setDataType(String dataType) {
        this.dataType = dataType;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Integer getDisplayOrder() {
        return displayOrder;
    }

    public void setDisplayOrder(Integer displayOrder) {
        this.displayOrder = displayOrder;
    }
}

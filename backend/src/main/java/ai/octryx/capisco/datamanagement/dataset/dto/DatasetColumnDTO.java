package ai.octryx.capisco.datamanagement.dataset.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetColumn;
import jakarta.validation.constraints.NotBlank;

@JsonIgnoreProperties(ignoreUnknown = true)
public class DatasetColumnDTO {
    
    private Long id;
    
    private Long datasetId;
    
    @NotBlank
    private String name;
    
    private String displayName;
    
    private String description;
    
    private String dataType;
    
    private boolean active = true;
    
    private Integer displayOrder;
    
    // Constructors
    public DatasetColumnDTO() {}
    
    public DatasetColumnDTO(DatasetColumn column) {
        this.id = column.getId();
        if (column.getDataset() != null) {
            this.datasetId = column.getDataset().getId();
        }
        this.name = column.getName();
        this.displayName = column.getDisplayName();
        this.description = column.getDescription();
        this.dataType = column.getDataType();
        this.active = column.isActive();
        this.displayOrder = column.getDisplayOrder();
    }
    
    // Getters and setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getDatasetId() {
        return datasetId;
    }

    public void setDatasetId(Long datasetId) {
        this.datasetId = datasetId;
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

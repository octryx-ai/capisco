package ai.octryx.capisco.datamanagement.dataset.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetMetric;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

@JsonIgnoreProperties(ignoreUnknown = true)
public class DatasetMetricDTO {
    
    private Long id;
    
    private Long datasetId;
    
    @NotBlank
    private String name;
    
    private String displayName;
    
    private String description;
    
    @NotNull
    private DatasetMetric.MetricType type;
    
    @NotBlank
    private String sourceColumn;
    
    private String expression;
    
    private String format;
    
    private Integer displayOrder;
    
    // Constructors
    public DatasetMetricDTO() {}
    
    public DatasetMetricDTO(DatasetMetric metric) {
        this.id = metric.getId();
        if (metric.getDataset() != null) {
            this.datasetId = metric.getDataset().getId();
        }
        this.name = metric.getName();
        this.displayName = metric.getDisplayName();
        this.description = metric.getDescription();
        this.type = metric.getType();
        this.sourceColumn = metric.getSourceColumn();
        this.expression = metric.getExpression();
        this.format = metric.getFormat();
        this.displayOrder = metric.getDisplayOrder();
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

    public DatasetMetric.MetricType getType() {
        return type;
    }

    public void setType(DatasetMetric.MetricType type) {
        this.type = type;
    }

    public String getSourceColumn() {
        return sourceColumn;
    }

    public void setSourceColumn(String sourceColumn) {
        this.sourceColumn = sourceColumn;
    }

    public String getExpression() {
        return expression;
    }

    public void setExpression(String expression) {
        this.expression = expression;
    }

    public String getFormat() {
        return format;
    }

    public void setFormat(String format) {
        this.format = format;
    }

    public Integer getDisplayOrder() {
        return displayOrder;
    }

    public void setDisplayOrder(Integer displayOrder) {
        this.displayOrder = displayOrder;
    }
}

package ai.octryx.capisco.datamanagement.dataset.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@JsonIgnoreProperties(ignoreUnknown = true)
public class DatasetDTO {
    
    private Long id;
    
    @NotBlank
    private String name;
    
    private String description;
    
    @NotNull
    private Dataset.DatasetType type;
    
    @NotNull
    private Long dataSourceId;
    
    private String dataSourceName;
    
    private List<Long> dataSourceIds = new ArrayList<>();
    
    private String tableName;
    
    private String query;
    
    private LocalDateTime createdAt;
    
    private LocalDateTime updatedAt;
    
    private List<DatasetColumnDTO> columns = new ArrayList<>();
    
    private List<DatasetMetricDTO> metrics = new ArrayList<>();
    
    private List<DatasetACLDto> acl = new ArrayList<>();
    
    /** Owning workspace (null = Global); on create only a wish the server checks. */
    private Long workspaceId;
    /** On create: make the dataset Global (administrators only). */
    private Boolean global;
    private List<Long> assignedWorkspaceIds = new ArrayList<>();

    public Long getWorkspaceId() { return workspaceId; }
    public void setWorkspaceId(Long workspaceId) { this.workspaceId = workspaceId; }
    public Boolean getGlobal() { return global; }
    public void setGlobal(Boolean global) { this.global = global; }
    public List<Long> getAssignedWorkspaceIds() { return assignedWorkspaceIds; }
    public void setAssignedWorkspaceIds(List<Long> ids) { this.assignedWorkspaceIds = ids; }

    // Constructors
    public DatasetDTO() {}
    
    public DatasetDTO(Dataset dataset) {
        this.id = dataset.getId();
        this.name = dataset.getName();
        this.description = dataset.getDescription();
        this.type = dataset.getType();
        if (dataset.getDataSource() != null) {
            this.dataSourceId = dataset.getDataSource().getId();
            this.dataSourceName = dataset.getDataSource().getName();
        }
        
        // Include all datasource IDs
        List<DataSource> allDataSources = dataset.getAllDataSources();
        this.dataSourceIds = allDataSources.stream()
                .map(DataSource::getId)
                .collect(Collectors.toList());
        this.tableName = dataset.getTableName();
        this.query = dataset.getQuery();
        this.workspaceId = dataset.getWorkspaceId();
        this.global = dataset.getWorkspaceId() == null;
        this.createdAt = dataset.getCreatedAt();
        this.updatedAt = dataset.getUpdatedAt();
        
        if (dataset.getColumns() != null) {
            this.columns = dataset.getColumns().stream()
                .map(DatasetColumnDTO::new)
                .collect(Collectors.toList());
        }
        
        if (dataset.getMetrics() != null) {
            this.metrics = dataset.getMetrics().stream()
                .map(DatasetMetricDTO::new)
                .collect(Collectors.toList());
        }
        
        if (dataset.getAccessControlList() != null) {
            this.acl = dataset.getAccessControlList().stream()
                .map(DatasetACLDto::new)
                .collect(Collectors.toList());
        }
    }
    
    // Getters and setters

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

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public Dataset.DatasetType getType() {
        return type;
    }

    public void setType(Dataset.DatasetType type) {
        this.type = type;
    }

    public Long getDataSourceId() {
        return dataSourceId;
    }

    public void setDataSourceId(Long dataSourceId) {
        this.dataSourceId = dataSourceId;
    }

    public String getDataSourceName() {
        return dataSourceName;
    }

    public void setDataSourceName(String dataSourceName) {
        this.dataSourceName = dataSourceName;
    }
    
    public List<Long> getDataSourceIds() {
        return dataSourceIds;
    }
    
    public void setDataSourceIds(List<Long> dataSourceIds) {
        this.dataSourceIds = dataSourceIds;
    }

    public String getTableName() {
        return tableName;
    }

    public void setTableName(String tableName) {
        this.tableName = tableName;
    }

    public String getQuery() {
        return query;
    }

    public void setQuery(String query) {
        this.query = query;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public List<DatasetColumnDTO> getColumns() {
        return columns;
    }

    public void setColumns(List<DatasetColumnDTO> columns) {
        this.columns = columns;
    }

    public List<DatasetMetricDTO> getMetrics() {
        return metrics;
    }

    public void setMetrics(List<DatasetMetricDTO> metrics) {
        this.metrics = metrics;
    }
    
    public List<DatasetACLDto> getAcl() {
        return acl;
    }
    
    public void setAcl(List<DatasetACLDto> acl) {
        this.acl = acl;
    }
}

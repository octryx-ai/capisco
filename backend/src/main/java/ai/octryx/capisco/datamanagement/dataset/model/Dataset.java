package ai.octryx.capisco.datamanagement.dataset.model;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "datasets")
public class Dataset {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 100)
    /** Unique per owner (one workspace, or Global), not across the installation. */
    @Column(nullable = false)
    private String name;

    /** Owning workspace; null = Global (see workspace.ownership). */
    @Column(name = "workspace_id")
    private Long workspaceId;

    public Long getWorkspaceId() { return workspaceId; }
    public void setWorkspaceId(Long workspaceId) { this.workspaceId = workspaceId; }

    /**
     * Stable across environments - what staging matches a dataset by, so a
     * dataset renamed at the origin is renamed everywhere instead of being
     * deleted and created anew (losing columns and ACLs on the way).
     */
    @Column(name = "uuid", length = 36)
    private String uuid;

    public String getUuid() { return uuid; }
    public void setUuid(String uuid) { this.uuid = uuid; }


    @Size(max = 500)
    private String description;

    @NotNull
    @Enumerated(EnumType.STRING)
    private DatasetType type;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "datasource_id", nullable = false)
    private DataSource dataSource;
    
    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(
        name = "dataset_datasources",
        joinColumns = @JoinColumn(name = "dataset_id"),
        inverseJoinColumns = @JoinColumn(name = "datasource_id")
    )
    private List<DataSource> dataSources = new ArrayList<>();

    @Size(max = 100)
    private String tableName;

    @Column(columnDefinition = "TEXT")
    private String query;

    /** The time field a chart uses for its time range when the chart names none. */
    @Column(name = "default_time_column", length = 100)
    private String defaultTimeColumn;

    public String getDefaultTimeColumn() { return defaultTimeColumn; }
    public void setDefaultTimeColumn(String defaultTimeColumn) { this.defaultTimeColumn = defaultTimeColumn; }

    /** Which telemetry shape the rows have (logs, spans, metrics) and the column of each role, as JSON; null = none. */
    @Column(name = "telemetry", columnDefinition = "TEXT")
    private String telemetry;

    public String getTelemetry() { return telemetry; }
    public void setTelemetry(String telemetry) { this.telemetry = telemetry; }

    @Column(updatable = false)
    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;

    @OneToMany(mappedBy = "dataset", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<DatasetColumn> columns = new ArrayList<>();

    @OneToMany(mappedBy = "dataset", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<DatasetMetric> metrics = new ArrayList<>();

    @OneToMany(mappedBy = "dataset", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    private List<DatasetACL> accessControlList = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        if (uuid == null || uuid.isBlank()) {
            uuid = java.util.UUID.randomUUID().toString();
        }
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    // Enum for dataset type
    public enum DatasetType {
        STATIC,
        VIRTUAL
    }

    // Constructors, getters, and setters
    public Dataset() {
    }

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

    public DatasetType getType() {
        return type;
    }

    public void setType(DatasetType type) {
        this.type = type;
    }

    public DataSource getDataSource() {
        return dataSource;
    }

    public void setDataSource(DataSource dataSource) {
        this.dataSource = dataSource;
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

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public List<DatasetColumn> getColumns() {
        return columns;
    }

    public void setColumns(List<DatasetColumn> columns) {
        this.columns.clear();
        if (columns != null) {
            this.columns.addAll(columns);
        }
    }

    public List<DatasetMetric> getMetrics() {
        return metrics;
    }

    public void setMetrics(List<DatasetMetric> metrics) {
        this.metrics.clear();
        if (metrics != null) {
            this.metrics.addAll(metrics);
        }
    }
    
    public List<DataSource> getDataSources() {
        return dataSources;
    }
    
    public void setDataSources(List<DataSource> dataSources) {
        this.dataSources.clear();
        if (dataSources != null) {
            this.dataSources.addAll(dataSources);
        }
    }
    
    /**
     * Get all data sources for this dataset (backward compatibility + multi-datasource support)
     * Returns the primary datasource + all additional datasources
     */
    public List<DataSource> getAllDataSources() {
        List<DataSource> allDataSources = new ArrayList<>();
        
        // Always include the primary datasource for backward compatibility
        if (dataSource != null) {
            allDataSources.add(dataSource);
        }
        
        // Add any additional datasources, but avoid duplicates
        if (dataSources != null) {
            for (DataSource ds : dataSources) {
                if (!allDataSources.contains(ds)) {
                    allDataSources.add(ds);
                }
            }
        }
        
        return allDataSources;
    }

    // Helper methods
    public void addColumn(DatasetColumn column) {
        columns.add(column);
        column.setDataset(this);
    }

    public void removeColumn(DatasetColumn column) {
        columns.remove(column);
        column.setDataset(null);
    }

    public void addMetric(DatasetMetric metric) {
        metrics.add(metric);
        metric.setDataset(this);
    }

    public void removeMetric(DatasetMetric metric) {
        metrics.remove(metric);
        metric.setDataset(null);
    }

    public List<DatasetACL> getAccessControlList() { return accessControlList; }
    public void setAccessControlList(List<DatasetACL> accessControlList) { this.accessControlList = accessControlList; }

    public void addAccessControl(DatasetACL acl) {
        accessControlList.add(acl);
        acl.setDataset(this);
    }

    public void removeAccessControl(DatasetACL acl) {
        accessControlList.remove(acl);
        acl.setDataset(null);
    }
}

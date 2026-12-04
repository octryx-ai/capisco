package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Central query library: named, reusable query definitions (analogous to the
 * mapping lists). Pages adopt a definition as a page query (a copy in the
 * layout JSON) - the library is the template and the documented place saying
 * what a business query should look like.
 */
@Entity
@Table(name = "appbuilder_query_definition")
public class QueryDefinition {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "name", nullable = false, unique = true)
    private String name;

    @Column(name = "description")
    private String description;

    @Column(name = "dataset_id")
    private Long datasetId;

    @Column(name = "sql_text", columnDefinition = "TEXT")
    private String sql;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "updated_by")
    private String updatedBy;

    @PrePersist
    @PreUpdate
    void touch() {
        this.updatedAt = LocalDateTime.now();
        if (uuid == null || uuid.isBlank()) {
            uuid = java.util.UUID.randomUUID().toString();
        }
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Long getDatasetId() { return datasetId; }
    public void setDatasetId(Long datasetId) { this.datasetId = datasetId; }
    public String getSql() { return sql; }
    public void setSql(String sql) { this.sql = sql; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }

    /**
     * Stable identifier across environments - see AppBuilderPage.uuid.
     * The numeric id differs per environment and is no use for comparison.
     */
    @Column(name = "uuid", length = 36, unique = true)
    private String uuid;

    public String getUuid() {
        return uuid;
    }

    public void setUuid(String uuid) {
        this.uuid = uuid;
    }
}

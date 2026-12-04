package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;

import java.time.LocalDateTime;

/**
 * Reusable container template: a stored container including its widgets, which
 * can be inserted into any page.
 */
@Entity
@Table(name = "appbuilder_templates")
public class AppBuilderTemplate {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Column(nullable = false, length = 150)
    private String name;

    @Column(length = 500)
    private String description;

    /** The container (including components) as JSON. */
    @Column(name = "container_json", columnDefinition = "TEXT", nullable = false)
    private String containerJson;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    /** Shared with every builder (administrators only); false is the creator's own. Older rows (null) count as shared. */
    @Column(name = "global_template")
    private Boolean global;

    @PrePersist
    void onCreate() {
        createdAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getContainerJson() { return containerJson; }
    public void setContainerJson(String containerJson) { this.containerJson = containerJson; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public Boolean getGlobal() { return global; }
    public void setGlobal(Boolean global) { this.global = global; }
    /** Shared with everybody: explicitly global, or an older row from before the flag. */
    public boolean shared() { return !Boolean.FALSE.equals(global); }
}

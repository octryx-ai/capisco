package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "appbuilder_page")
public class AppBuilderPage {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "design_id", nullable = false)
    private String designId;

    @Column(name = "name")
    private String name;

    @Column(name = "active_version")
    private Integer activeVersion;

    @Column(name = "draft_version")
    private Integer draftVersion;

    @Column(name = "published_by")
    private String publishedBy;

    @Column(name = "published_at")
    private LocalDateTime publishedAt;

    /**
     * User name of the owner, who may always see, edit, publish and delete the page. Null for pages without an owner.
     */
    @Column(name = "owner")
    private String owner;

    /**
     * Application the page belongs to (grouping in the App Builder and the basis
     * for readable URLs). Null = not assigned to any application.
     */
    @Column(name = "application_id")
    private Long applicationId;

    /** Stages this object exists on (stage.StageService), comma separated; empty = everywhere. */
    @Column(name = "stages", length = 100)
    private String stages;

    /**
     * Technical address name (/app-name/THIS-NAME), derived from the display name when empty. Keeps pages with the
     * same display name reachable.
     */
    @Column(name = "slug")
    private String slug;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getDesignId() { return designId; }
    public void setDesignId(String designId) { this.designId = designId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public Integer getActiveVersion() { return activeVersion; }
    public void setActiveVersion(Integer activeVersion) { this.activeVersion = activeVersion; }
    public Integer getDraftVersion() { return draftVersion; }
    public void setDraftVersion(Integer draftVersion) { this.draftVersion = draftVersion; }
    public String getPublishedBy() { return publishedBy; }
    public void setPublishedBy(String publishedBy) { this.publishedBy = publishedBy; }
    public LocalDateTime getPublishedAt() { return publishedAt; }
    public void setPublishedAt(LocalDateTime publishedAt) { this.publishedAt = publishedAt; }
    public String getOwner() { return owner; }
    public void setOwner(String owner) { this.owner = owner; }
    public Long getApplicationId() { return applicationId; }
    public void setApplicationId(Long applicationId) { this.applicationId = applicationId; }
    public String getSlug() { return slug; }
    public void setSlug(String slug) { this.slug = slug; }

    /**
     * Stable identifier across environments, assigned once and kept through export and import. Numeric ids and names
     * differ between environments.
     */
    @Column(name = "uuid", length = 36, unique = true)
    private String uuid;

    @PrePersist
    public void assignIdentifier() {
        if (uuid == null || uuid.isBlank()) {
            uuid = java.util.UUID.randomUUID().toString();
        }
    }

    public String getUuid() {
        return uuid;
    }

    public void setUuid(String uuid) {
        this.uuid = uuid;
    }

    public String getStages() {
        return stages;
    }

    public void setStages(String stages) {
        this.stages = stages == null || stages.isBlank() ? null : stages.trim();
    }
}


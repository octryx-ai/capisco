package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;

import java.time.LocalDateTime;

/**
 * Custom AppBuilder widget. Its code (HTML/CSS/JS) is rendered sandboxed in the
 * frontend (iframe); the properties schema describes the configurable fields
 * offered in the properties panel.
 */
@Entity
@Table(name = "appbuilder_custom_widgets")
public class CustomWidget {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Unique technical name (becomes the component type custom:<name>). */
    @NotBlank
    @Column(nullable = false, unique = true, length = 100)
    private String name;

    @NotBlank
    @Column(nullable = false, length = 150)
    private String label;

    @Column(length = 500)
    private String description;

    /** Lucide icon name for the palette. */
    @Column(length = 50)
    private String icon;

    @Column(length = 50)
    private String category = "Custom";

    /** HTML/CSS/JS of the widget (runs in the sandboxed iframe with the bridge API). */
    @Column(columnDefinition = "TEXT")
    private String code;

    /** JSON array of the configurable fields: [{key,label,type,options,defaultValue}]. */
    @Column(name = "properties_schema", columnDefinition = "TEXT")
    private String propertiesSchema;

    @Column(nullable = false)
    private boolean enabled = true;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        if (uuid == null || uuid.isBlank()) {
            uuid = java.util.UUID.randomUUID().toString();
        }

        createdAt = LocalDateTime.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getIcon() { return icon; }
    public void setIcon(String icon) { this.icon = icon; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getPropertiesSchema() { return propertiesSchema; }
    public void setPropertiesSchema(String propertiesSchema) { this.propertiesSchema = propertiesSchema; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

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

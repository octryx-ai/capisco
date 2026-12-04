package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * A named, reusable dialog for pages and action buttons. REQUEST asks for values before execution, RESPONSE shows
 * values after it.
 */
@Entity
@Table(name = "appbuilder_dialog_definition")
public class DialogDefinition {

    public enum Purpose { REQUEST, RESPONSE }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "name", nullable = false, unique = true)
    private String name;

    @Column(name = "description")
    private String description;

    /** Heading of the dialog. May be a translation key. */
    @Column(name = "title")
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(name = "purpose", nullable = false, length = 16)
    private Purpose purpose = Purpose.REQUEST;

    /**
     * The fields as a JSON array:
     * [{name, label, type: text|number|password|select|readonly,
     *   options: [{value,label}], default, mandatory, copyable}]
     *
     * Deliberately text: the field list is configuration, not a relation. It is
     * read as a whole and written as a whole.
     */
    @Column(name = "fields_json", columnDefinition = "TEXT")
    private String fieldsJson;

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
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public Purpose getPurpose() { return purpose; }
    public void setPurpose(Purpose purpose) { this.purpose = purpose; }
    public String getFieldsJson() { return fieldsJson; }
    public void setFieldsJson(String fieldsJson) { this.fieldsJson = fieldsJson; }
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

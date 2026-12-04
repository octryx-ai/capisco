package ai.octryx.capisco.environment;

import ai.octryx.capisco.util.EncryptDecryptConverter;
import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * A value that differs per environment, so settings can reference it by name (${DB_HOST}) and travel without it.
 * Only the declaration is exported; the value never leaves its environment.
 */
@Entity
@Table(name = "environment_variable")
public class EnvironmentVariable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** The name that is referred to: ${DB_HOST}. */
    @Column(name = "name", nullable = false, unique = true, length = 200)
    private String name;

    @Column(name = "description", length = 1000)
    private String description;

    /**
     * Always stored encrypted - the address too. Whoever looks into a database
     * does not need to know where production stands.
     */
    @Convert(converter = EncryptDecryptConverter.class)
    @Column(name = "value", length = 4000)
    private String value;

    /**
     * Secret means: the interface NEVER returns the value, not even to an
     * administrator. They can set it, not read it.
     */
    @Column(name = "secret", nullable = false)
    private boolean secret = false;

    @Column(name = "uuid", length = 36)
    private String uuid;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "updated_by")
    private String updatedBy;

    @PrePersist
    public void beforeCreate() {
        if (uuid == null || uuid.isBlank()) uuid = java.util.UUID.randomUUID().toString();
        updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    public void beforeChanging() {
        updatedAt = LocalDateTime.now();
    }

    /** A variable without a value is an open task, not an error. */
    public boolean isSet() {
        return value != null && !value.isBlank();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getValue() { return value; }
    public void setValue(String value) { this.value = value; }
    public boolean isSecret() { return secret; }
    public void setSecret(boolean secret) { this.secret = secret; }
    public String getUuid() { return uuid; }
    public void setUuid(String uuid) { this.uuid = uuid; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }
}

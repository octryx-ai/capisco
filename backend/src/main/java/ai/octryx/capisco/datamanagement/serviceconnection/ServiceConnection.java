package ai.octryx.capisco.datamanagement.serviceconnection;

import ai.octryx.capisco.util.EncryptDecryptConverter;
import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * Service connection: one place for the address and credentials of a foreign server that flows
 * call. Kept out of the flow because flows are backed up, exported and put into Git.
 */
@Entity
@Table(name = "service_connection")
public class ServiceConnection {

    /** NONE - open service. HEADER - key in a header whose name the service prescribes (often X-API-Key). */
    public enum AuthMode { NONE, HEADER, BEARER, BASIC }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "name", nullable = false, unique = true)
    private String name;

    @Column(name = "description")
    private String description;

    /** Address up to and including the host, optionally with a fixed path prefix. */
    @Column(name = "base_url", nullable = false, length = 1000)
    private String baseUrl;

    @Enumerated(EnumType.STRING)
    @Column(name = "auth_mode", nullable = false)
    private AuthMode authMode = AuthMode.NONE;

    /** Only with HEADER: name of the header. */
    @Column(name = "header_name")
    private String headerName;

    /** Only with BASIC. */
    @Column(name = "username")
    private String username;

    @Convert(converter = EncryptDecryptConverter.class)
    @Column(name = "secret", length = 2048)
    private String secret;

    @Column(name = "timeout_ms")
    private Integer timeoutMs = 30000;

    @Column(name = "active", nullable = false)
    private boolean active = true;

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

    public String getBaseUrl() { return baseUrl; }
    public void setBaseUrl(String baseUrl) { this.baseUrl = baseUrl; }

    public AuthMode getAuthMode() { return authMode; }
    public void setAuthMode(AuthMode authMode) { this.authMode = authMode; }

    public String getHeaderName() { return headerName; }
    public void setHeaderName(String headerName) { this.headerName = headerName; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public String getSecret() { return secret; }
    public void setSecret(String secret) { this.secret = secret; }

    public Integer getTimeoutMs() { return timeoutMs; }
    public void setTimeoutMs(Integer timeoutMs) { this.timeoutMs = timeoutMs; }

    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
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

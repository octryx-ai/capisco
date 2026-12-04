package ai.octryx.capisco.datamanagement.cloudaccount;

import ai.octryx.capisco.util.EncryptDecryptConverter;
import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Cloud account: one place for the AWS credentials several services use (DynamoDB data sources, SQS
 * connections). DEFAULT_CHAIN stores no keys and uses the AWS SDK default chain.
 */
@Entity
@Table(name = "cloud_account")
public class CloudAccount {

    public enum AuthMode { DEFAULT_CHAIN, STATIC }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "name", nullable = false, unique = true)
    private String name;

    @Column(name = "description")
    private String description;

    @Column(name = "provider", nullable = false)
    private String provider = "AWS";

    @Enumerated(EnumType.STRING)
    @Column(name = "auth_mode", nullable = false)
    private AuthMode authMode = AuthMode.DEFAULT_CHAIN;

    @Column(name = "region")
    private String region;

    @Column(name = "access_key_id")
    private String accessKeyId;

    @Convert(converter = EncryptDecryptConverter.class)
    @Column(name = "secret_key", length = 1024)
    private String secretKey;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @Column(name = "updated_by")
    private String updatedBy;

    @PrePersist
    @PreUpdate
    void touch() {
        this.updatedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }
    public AuthMode getAuthMode() { return authMode; }
    public void setAuthMode(AuthMode authMode) { this.authMode = authMode; }
    public String getRegion() { return region; }
    public void setRegion(String region) { this.region = region; }
    public String getAccessKeyId() { return accessKeyId; }
    public void setAccessKeyId(String accessKeyId) { this.accessKeyId = accessKeyId; }
    public String getSecretKey() { return secretKey; }
    public void setSecretKey(String secretKey) { this.secretKey = secretKey; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }
}

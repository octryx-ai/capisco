package ai.octryx.capisco.staging.model;

import ai.octryx.capisco.util.EncryptDecryptConverter;
import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * Where the synchronisation between environments goes: a folder or a remote repository. Why a managed object and not
 * an entry in the configuration file: test and production point at different branches of the same repository, and
 * whoever configures that is not a developer.
 */
@Entity
@Table(name = "git_target")
public class GitTarget {

    public enum Kind {
        /** A directory on this machine - for the start and for backups. */
        FOLDER,
        /** A remote repository over HTTPS. */
        REMOTE
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String name;

    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Kind kind = Kind.FOLDER;

    /** For FOLDER the path, for REMOTE the URL. */
    @Column(nullable = false, length = 1000)
    private String location;

    /** The branch. Default "master". */
    @Column(nullable = false, length = 200)
    private String branch = "master";

    private String username;

    /** Access token, stored encrypted. The interface never returns it - it only says WHETHER one is stored. */
    @Convert(converter = EncryptDecryptConverter.class)
    @Column(name = "secret", length = 2000)
    private String secret;

    /** Name and address for the author line of the commits. */
    private String authorName;
    private String authorEmail;

    /**
     * Folder inside the repository that belongs to this application, e.g. "capisco" in a repository shared with other
     * tools. Export writes, deletes and stages only there; import reads only there.
     */
    @Column(length = 200)
    private String subdir;

    /**
     * Defined by the environment (APP_STAGING_GIT_*), not by an administrator: credentials come from the environment
     * and are never stored, the target cannot be edited or deleted through the API, and nothing is pushed to it.
     */
    // With a default: added to an existing table, the rows already there need a value.
    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean managed = false;

    @Column(nullable = false)
    private boolean active = true;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private LocalDateTime lastSyncAt;
    private String lastCommit;

    @PrePersist
    void create() {
        createdAt = LocalDateTime.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    void touch() {
        updatedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public Kind getKind() { return kind; }
    public void setKind(Kind kind) { this.kind = kind; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getBranch() { return branch; }
    public void setBranch(String branch) { this.branch = branch; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public String getSecret() { return secret; }
    public void setSecret(String secret) { this.secret = secret; }

    public String getAuthorName() { return authorName; }
    public void setAuthorName(String authorName) { this.authorName = authorName; }

    public String getAuthorEmail() { return authorEmail; }
    public void setAuthorEmail(String authorEmail) { this.authorEmail = authorEmail; }

    public String getSubdir() { return subdir; }
    public void setSubdir(String subdir) { this.subdir = subdir; }

    public boolean isManaged() { return managed; }
    public void setManaged(boolean managed) { this.managed = managed; }

    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }

    public LocalDateTime getLastSyncAt() { return lastSyncAt; }
    public void setLastSyncAt(LocalDateTime lastSyncAt) { this.lastSyncAt = lastSyncAt; }

    public String getLastCommit() { return lastCommit; }
    public void setLastCommit(String lastCommit) { this.lastCommit = lastCommit; }
}

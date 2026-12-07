package ai.octryx.capisco.servicetarget;

import jakarta.persistence.*;

import java.time.Instant;

/** A named, versioned set of service targets of a workspace; the current version's definition is kept as JSON. */
@Entity
@Table(name = "service_target_policy", uniqueConstraints = @UniqueConstraint(name = "uk_service_target_policy",
        columnNames = {"workspace_id", "name"}))
public class ServiceTargetPolicy {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "workspace_id", nullable = false)
    private Long workspaceId;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "version", nullable = false)
    private int version;

    @Column(name = "definition", nullable = false, columnDefinition = "TEXT")
    private String definition;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Column(name = "updated_by", length = 100)
    private String updatedBy;

    protected ServiceTargetPolicy() {
    }

    public ServiceTargetPolicy(Long workspaceId, String name) {
        this.workspaceId = workspaceId;
        this.name = name;
    }

    public void next(String json, String user, Instant at) {
        this.version++;
        this.definition = json;
        this.active = true;
        this.updatedBy = user;
        this.updatedAt = at;
    }

    public void retire(String user, Instant at) {
        this.active = false;
        this.updatedBy = user;
        this.updatedAt = at;
    }

    public Long getId() { return id; }
    public Long getWorkspaceId() { return workspaceId; }
    public String getName() { return name; }
    public int getVersion() { return version; }
    public String getDefinition() { return definition; }
    public boolean isActive() { return active; }
    public Instant getUpdatedAt() { return updatedAt; }
    public String getUpdatedBy() { return updatedBy; }
}

package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * Endpoint-side approval policy: writes to the target only through the approval path, direct calls get 403 whatever
 * the role. targetId null applies to all targets of the type.
 */
@Entity
@Table(
    name = "approval_policy",
    uniqueConstraints = @UniqueConstraint(
        name = "uq_approval_policy_target",
        columnNames = {"target_type", "target_id"}
    )
)
public class ApprovalPolicy {

    public enum TargetType {
        /** Write path POST /api/datasets/{id}/write (targetId = dataset id). */
        DATASET_WRITE,
        /** Write path POST /api/datasources/{id}/kv/write (targetId = data source id). */
        KV_WRITE,
        /**
         * Applying a schema plan to a data source (targetId = data source id). Off unless a policy exists, so it can
         * be on for production and off for a sandbox.
         */
        SCHEMA_APPLY
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "target_type", nullable = false, length = 32)
    private TargetType targetType;

    /** Dataset or datasource ID; null = all targets of that type. */
    @Column(name = "target_id")
    private Long targetId;

    @Column(name = "enabled", nullable = false)
    private boolean enabled = true;

    @Column(name = "note", length = 500)
    private String note;

    @Column(name = "created_by")
    private String createdBy;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public TargetType getTargetType() { return targetType; }
    public void setTargetType(TargetType targetType) { this.targetType = targetType; }
    public Long getTargetId() { return targetId; }
    public void setTargetId(Long targetId) { this.targetId = targetId; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}

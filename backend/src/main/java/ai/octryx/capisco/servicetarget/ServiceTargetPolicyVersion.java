package ai.octryx.capisco.servicetarget;

import jakarta.persistence.*;

import java.time.Instant;

/** Every saved version of a policy, so a clock always knows the targets it was started with. */
@Entity
@Table(name = "service_target_policy_version", uniqueConstraints = @UniqueConstraint(name = "uk_service_target_policy_version",
        columnNames = {"policy_id", "version"}))
public class ServiceTargetPolicyVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "policy_id", nullable = false)
    private Long policyId;

    @Column(name = "version", nullable = false)
    private int version;

    @Column(name = "definition", nullable = false, columnDefinition = "TEXT")
    private String definition;

    @Column(name = "note", length = 500)
    private String note;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    protected ServiceTargetPolicyVersion() {
    }

    public ServiceTargetPolicyVersion(ServiceTargetPolicy policy, String note) {
        this.policyId = policy.getId();
        this.version = policy.getVersion();
        this.definition = policy.getDefinition();
        this.note = note;
        this.createdAt = policy.getUpdatedAt();
        this.createdBy = policy.getUpdatedBy();
    }

    public Long getPolicyId() { return policyId; }
    public int getVersion() { return version; }
    public String getDefinition() { return definition; }
    public String getNote() { return note; }
    public Instant getCreatedAt() { return createdAt; }
    public String getCreatedBy() { return createdBy; }
}

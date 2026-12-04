package ai.octryx.capisco.audit.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * An entry in the audit record: who changed what and when, chained by {@code AuditHashChain} for verification.
 * Not the technical access log ({@link AccessLogEntry}); visible under {@code /api/audit-logs}.
 */
@Entity
@Table(name = "audit_log")
public class AuditLogEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Instant timestamp;

    @Column(length = 255)
    private String username;

    @Column(length = 50)
    private String action;

    @Column(length = 100)
    private String entityType;

    @Column(length = 100)
    private String entityId;

    @Column(columnDefinition = "TEXT")
    private String details;

    @Column(length = 100)
    private String tenantId;

    // ---------------------------------------------------------------- Flow
    // Where the entry came from. For a change out of a flow it has to be
    // traceable WHICH flow in which version made it - "the system" as the
    // originator is not enough for an audit record.

    @Column(name = "workflow_id")
    private Long workflowId;

    @Column(name = "workflow_name", length = 255)
    private String workflowName;

    @Column(name = "workflow_version")
    private Integer workflowVersion;

    @Column(name = "node_id", length = 100)
    private String nodeId;

    /** SUCCESS or FAILED - an attempt that failed belongs in the record too. */
    @Column(name = "outcome", length = 20)
    private String outcome;

    // ------------------------------------------------------------ Chain
    // Every entry carries the fingerprint of the previous one. If a row is
    // changed or removed later, the chain no longer matches from there on -
    // that shows up on verification instead of staying unnoticed.

    @Column(name = "prev_hash", length = 64)
    private String prevHash;

    @Column(name = "entry_hash", length = 64)
    private String entryHash;

    public AuditLogEntry() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Instant getTimestamp() {
        return timestamp;
    }

    public void setTimestamp(Instant timestamp) {
        this.timestamp = timestamp;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getAction() {
        return action;
    }

    public void setAction(String action) {
        this.action = action;
    }

    public String getEntityType() {
        return entityType;
    }

    public void setEntityType(String entityType) {
        this.entityType = entityType;
    }

    public String getEntityId() {
        return entityId;
    }

    public void setEntityId(String entityId) {
        this.entityId = entityId;
    }

    public String getDetails() {
        return details;
    }

    public void setDetails(String details) {
        this.details = details;
    }

    public String getTenantId() {
        return tenantId;
    }

    public void setTenantId(String tenantId) {
        this.tenantId = tenantId;
    }

    public Long getWorkflowId() { return workflowId; }
    public void setWorkflowId(Long workflowId) { this.workflowId = workflowId; }

    public String getWorkflowName() { return workflowName; }
    public void setWorkflowName(String workflowName) { this.workflowName = workflowName; }

    public Integer getWorkflowVersion() { return workflowVersion; }
    public void setWorkflowVersion(Integer workflowVersion) { this.workflowVersion = workflowVersion; }

    public String getNodeId() { return nodeId; }
    public void setNodeId(String nodeId) { this.nodeId = nodeId; }

    public String getOutcome() { return outcome; }
    public void setOutcome(String outcome) { this.outcome = outcome; }

    public String getPrevHash() { return prevHash; }
    public void setPrevHash(String prevHash) { this.prevHash = prevHash; }

    public String getEntryHash() { return entryHash; }
    public void setEntryHash(String entryHash) { this.entryHash = entryHash; }
}

package ai.octryx.capisco.workflow.model;

import io.hypersistence.utils.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import org.hibernate.annotations.Type;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * A flow waiting for an external event (reply, customer answer, nightly reconciliation).
 * The graph is stored as a snapshot, so the flow continues with the version it began with.
 */
@Entity
@Table(name = "workflow_event_wait", indexes = {
        @Index(name = "idx_event_wait_lookup", columnList = "event_name,correlation_key,status")
})
public class WorkflowEventWait {

    public enum Status { WAITING, SIGNALLED, TIMED_OUT, CANCELLED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "wait_id", nullable = false, unique = true, length = 64)
    private String waitId;

    @Column(name = "workflow_id", nullable = false)
    private Long workflowId;

    @Column(name = "workflow_version", nullable = false)
    private Integer workflowVersion;

    @Column(name = "node_id", nullable = false, length = 100)
    private String nodeId;

    /** Business name of the expected event, e.g. "partner.response". */
    @Column(name = "event_name", nullable = false, length = 200)
    private String eventName;

    /** Ties the event to this flow, usually an order or ticket number; without it any event of that name matches. */
    @Column(name = "correlation_key", length = 255)
    private String correlationKey;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private Status status = Status.WAITING;

    @Column(name = "wait_until")
    private LocalDateTime waitUntil;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "finished_at")
    private LocalDateTime finishedAt;

    @Column(name = "created_by", length = 255)
    private String createdBy;

    @Column(name = "tenant_id", length = 100)
    private String tenantId;

    @Type(JsonType.class)
    @Column(name = "context_data", columnDefinition = "JSONB")
    private Map<String, Object> contextData;

    @Type(JsonType.class)
    @Column(name = "nodes_snapshot", columnDefinition = "JSONB")
    private List<Map<String, Object>> nodesSnapshot;

    @Type(JsonType.class)
    @Column(name = "edges_snapshot", columnDefinition = "JSONB")
    private List<Map<String, Object>> edgesSnapshot;

    public Long getId() { return id; }
    public String getWaitId() { return waitId; }
    public void setWaitId(String waitId) { this.waitId = waitId; }
    public Long getWorkflowId() { return workflowId; }
    public void setWorkflowId(Long workflowId) { this.workflowId = workflowId; }
    public Integer getWorkflowVersion() { return workflowVersion; }
    public void setWorkflowVersion(Integer workflowVersion) { this.workflowVersion = workflowVersion; }
    public String getNodeId() { return nodeId; }
    public void setNodeId(String nodeId) { this.nodeId = nodeId; }
    public String getEventName() { return eventName; }
    public void setEventName(String eventName) { this.eventName = eventName; }
    public String getCorrelationKey() { return correlationKey; }
    public void setCorrelationKey(String correlationKey) { this.correlationKey = correlationKey; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public LocalDateTime getWaitUntil() { return waitUntil; }
    public void setWaitUntil(LocalDateTime waitUntil) { this.waitUntil = waitUntil; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getFinishedAt() { return finishedAt; }
    public void setFinishedAt(LocalDateTime finishedAt) { this.finishedAt = finishedAt; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public Map<String, Object> getContextData() { return contextData; }
    public void setContextData(Map<String, Object> contextData) { this.contextData = contextData; }
    public List<Map<String, Object>> getNodesSnapshot() { return nodesSnapshot; }
    public void setNodesSnapshot(List<Map<String, Object>> nodesSnapshot) { this.nodesSnapshot = nodesSnapshot; }
    public List<Map<String, Object>> getEdgesSnapshot() { return edgesSnapshot; }
    public void setEdgesSnapshot(List<Map<String, Object>> edgesSnapshot) { this.edgesSnapshot = edgesSnapshot; }
}

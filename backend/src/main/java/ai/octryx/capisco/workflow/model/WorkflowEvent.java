package ai.octryx.capisco.workflow.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** A notification raised by a workflow event node. */
@Entity
@Table(name = "workflow_events")
@Getter
@Setter
public class WorkflowEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "event_id", unique = true, nullable = false)
    private String eventId; // UUID for external reference

    @Column(name = "workflow_id", nullable = false)
    private Long workflowId;

    @Column(name = "workflow_version", nullable = false)
    private Integer workflowVersion;

    @Column(name = "node_id", nullable = false)
    private String nodeId;

    @Column(name = "tenant_id", nullable = false)
    private String tenantId;

    @Column(name = "triggered_by", nullable = false)
    private String triggeredBy; // User who triggered the workflow

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false)
    private EventType eventType;

    @Column(name = "title", nullable = false)
    private String title;

    @Column(name = "message", columnDefinition = "TEXT")
    private String message;

    @Enumerated(EnumType.STRING)
    @Column(name = "scope", nullable = false)
    private EventScope scope;

    @Column(name = "target_users", columnDefinition = "TEXT") // JSON array
    private String targetUsers;

    @Column(name = "target_roles", columnDefinition = "TEXT") // JSON array
    private String targetRoles;

    @Enumerated(EnumType.STRING)
    @Column(name = "priority", nullable = false)
    private EventPriority priority;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private EventStatus status;

    @Column(name = "triggered_at", nullable = false)
    private LocalDateTime triggeredAt;

    @Column(name = "sent_at")
    private LocalDateTime sentAt;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "context_data", columnDefinition = "JSONB")
    private String contextData; // Workflow context at event time

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "metadata", columnDefinition = "JSONB")
    private String metadata; // Event-specific data (email addresses, webhook URLs, etc.)

    @Column(name = "retry_count")
    private Integer retryCount = 0;

    @Column(name = "read_by", columnDefinition = "TEXT")
    private String readBy; // JSON array of usernames that marked the notification as read

    public WorkflowEvent() {}

    public WorkflowEvent(String eventId, Long workflowId, Integer workflowVersion, 
                        String nodeId, String tenantId, String triggeredBy, EventType eventType) {
        this.eventId = eventId;
        this.workflowId = workflowId;
        this.workflowVersion = workflowVersion;
        this.nodeId = nodeId;
        this.tenantId = tenantId;
        this.triggeredBy = triggeredBy;
        this.eventType = eventType;
        this.status = EventStatus.PENDING;
        this.priority = EventPriority.NORMAL;
        this.triggeredAt = LocalDateTime.now();
    }

    public Integer getRetryCount() {
        return retryCount != null ? retryCount : 0;
    }

    public boolean isPending() {
        return EventStatus.PENDING.equals(this.status);
    }

    public boolean isSent() {
        return EventStatus.SENT.equals(this.status);
    }

    public boolean isHighPriority() {
        return EventPriority.HIGH.equals(this.priority) || EventPriority.URGENT.equals(this.priority);
    }

    public void markAsSent() {
        this.status = EventStatus.SENT;
        this.sentAt = LocalDateTime.now();
    }

    public void markAsFailed(String errorMessage) {
        this.status = EventStatus.FAILED;
        this.errorMessage = errorMessage;
        this.sentAt = LocalDateTime.now();
    }
}
package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * Four-eyes approval request for an action button; on approval the action is read fresh from the stored layout, the
 * requester supplies only data. Status: PENDING -> EXECUTED | FAILED | REJECTED | CANCELLED.
 */
@Entity
@Table(
    name = "appbuilder_action_approval",
    indexes = {
        @Index(name = "idx_appb_approval_status", columnList = "status"),
        @Index(name = "idx_appb_approval_page", columnList = "page_id,status"),
        @Index(name = "idx_appb_approval_requester", columnList = "requested_by")
    }
)
public class AppBuilderActionApproval {

    public enum Status { PENDING, EXECUTED, FAILED, REJECTED, CANCELLED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "page_id", nullable = false)
    private Long pageId;

    /** Widget the button belongs to (informational). */
    @Column(name = "component_id")
    private String componentId;

    /** Button ID within the page's actionButtons configuration. */
    @Column(name = "button_id", nullable = false)
    private String buttonId;

    /** Label at the time of the request - for the queue display. */
    @Column(name = "button_label")
    private String buttonLabel;

    /** http | workflow | write - at the time of the request (informational). */
    @Column(name = "action_type", length = 32)
    private String actionType;

    /**
     * Payload of the requester as JSON: {"rows": [...], "inputs": {...}}.
     * DATA ONLY - the action configuration comes from the layout at execution time.
     */
    @Column(name = "payload_json", columnDefinition = "TEXT")
    private String payloadJson;

    /** Required approver role (normalised), taken from the button configuration. */
    @Column(name = "approver_role")
    private String approverRole;

    @Column(name = "requested_by", nullable = false)
    private String requestedBy;

    @Column(name = "requested_at", nullable = false)
    private LocalDateTime requestedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 16)
    private Status status = Status.PENDING;

    /** Who approved or rejected. */
    @Column(name = "decided_by")
    private String decidedBy;

    @Column(name = "decided_at")
    private LocalDateTime decidedAt;

    @Column(name = "decision_comment", length = 1000)
    private String decisionComment;

    /** Result of the execution (or error text) as JSON/text. */
    @Column(name = "result_json", columnDefinition = "TEXT")
    private String resultJson;

    @PrePersist
    void onCreate() {
        if (requestedAt == null) requestedAt = LocalDateTime.now();
        if (status == null) status = Status.PENDING;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getPageId() { return pageId; }
    public void setPageId(Long pageId) { this.pageId = pageId; }
    public String getComponentId() { return componentId; }
    public void setComponentId(String componentId) { this.componentId = componentId; }
    public String getButtonId() { return buttonId; }
    public void setButtonId(String buttonId) { this.buttonId = buttonId; }
    public String getButtonLabel() { return buttonLabel; }
    public void setButtonLabel(String buttonLabel) { this.buttonLabel = buttonLabel; }
    public String getActionType() { return actionType; }
    public void setActionType(String actionType) { this.actionType = actionType; }
    public String getPayloadJson() { return payloadJson; }
    public void setPayloadJson(String payloadJson) { this.payloadJson = payloadJson; }
    public String getApproverRole() { return approverRole; }
    public void setApproverRole(String approverRole) {
        this.approverRole = AppBuilderPagePermission.normalizeRole(approverRole);
    }
    public String getRequestedBy() { return requestedBy; }
    public void setRequestedBy(String requestedBy) { this.requestedBy = requestedBy; }
    public LocalDateTime getRequestedAt() { return requestedAt; }
    public void setRequestedAt(LocalDateTime requestedAt) { this.requestedAt = requestedAt; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public String getDecidedBy() { return decidedBy; }
    public void setDecidedBy(String decidedBy) { this.decidedBy = decidedBy; }
    public LocalDateTime getDecidedAt() { return decidedAt; }
    public void setDecidedAt(LocalDateTime decidedAt) { this.decidedAt = decidedAt; }
    public String getDecisionComment() { return decisionComment; }
    public void setDecisionComment(String decisionComment) { this.decisionComment = decisionComment; }
    public String getResultJson() { return resultJson; }
    public void setResultJson(String resultJson) { this.resultJson = resultJson; }
}

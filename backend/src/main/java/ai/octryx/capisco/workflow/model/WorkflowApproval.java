package ai.octryx.capisco.workflow.model;

import com.fasterxml.jackson.annotation.JsonRawValue;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;

/** An approval request a paused workflow waits for. */
@Entity
@Table(name = "workflow_approvals")
public class WorkflowApproval {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    
    @Column(name = "approval_id", unique = true, nullable = false)
    private String approvalId; // UUID for external reference
    
    @Column(name = "workflow_id", nullable = false)
    private Long workflowId;
    
    @Column(name = "workflow_version", nullable = false)
    private Integer workflowVersion;
    
    @Column(name = "node_id", nullable = false)
    private String nodeId;
    
    @Column(name = "tenant_id", nullable = false)
    private String tenantId;
    
    @Column(name = "requested_by", nullable = false)
    private String requestedBy; // User who initiated the workflow
    
    @Column(name = "title", nullable = false)
    private String title;
    
    @Column(name = "description", columnDefinition = "TEXT")
    private String description;
    
    @Enumerated(EnumType.STRING)
    @Column(name = "approval_type", nullable = false)
    private ApprovalType approvalType;
    
    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private ApprovalStatus status;
    
    @Column(name = "required_roles", columnDefinition = "TEXT") // JSON array
    private String requiredRoles;
    
    @Column(name = "allow_self_approval", nullable = false)
    private Boolean allowSelfApproval = false;
    
    @Column(name = "approved_by")
    private String approvedBy;
    
    @Column(name = "approval_comment", columnDefinition = "TEXT")
    private String approvalComment;
    
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
    
    @Column(name = "completed_at")
    private LocalDateTime completedAt;
    
    @Column(name = "expires_at")
    private LocalDateTime expiresAt;
    
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "context_data", columnDefinition = "JSONB")
    private String contextData; // Workflow context at approval time

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "input_data", columnDefinition = "JSONB")
    private String inputData; // Input data for continuation

    /** JSON list of {label, value}: the few values that tell this request apart from others. */
    @Column(name = "input_summary", columnDefinition = "TEXT")
    private String inputSummary;
    
    public WorkflowApproval() {}
    
    public WorkflowApproval(String approvalId, Long workflowId, Integer workflowVersion, 
                           String nodeId, String tenantId, String requestedBy) {
        this.approvalId = approvalId;
        this.workflowId = workflowId;
        this.workflowVersion = workflowVersion;
        this.nodeId = nodeId;
        this.tenantId = tenantId;
        this.requestedBy = requestedBy;
        this.status = ApprovalStatus.PENDING;
        this.createdAt = LocalDateTime.now();
    }
    
    public Long getId() {
        return id;
    }
    
    public void setId(Long id) {
        this.id = id;
    }
    
    public String getApprovalId() {
        return approvalId;
    }
    
    public void setApprovalId(String approvalId) {
        this.approvalId = approvalId;
    }
    
    public Long getWorkflowId() {
        return workflowId;
    }
    
    public void setWorkflowId(Long workflowId) {
        this.workflowId = workflowId;
    }
    
    public Integer getWorkflowVersion() {
        return workflowVersion;
    }
    
    public void setWorkflowVersion(Integer workflowVersion) {
        this.workflowVersion = workflowVersion;
    }
    
    public String getNodeId() {
        return nodeId;
    }
    
    public void setNodeId(String nodeId) {
        this.nodeId = nodeId;
    }
    
    public String getTenantId() {
        return tenantId;
    }
    
    public void setTenantId(String tenantId) {
        this.tenantId = tenantId;
    }
    
    public String getRequestedBy() {
        return requestedBy;
    }
    
    public void setRequestedBy(String requestedBy) {
        this.requestedBy = requestedBy;
    }
    
    public String getTitle() {
        return title;
    }
    
    public void setTitle(String title) {
        this.title = title;
    }
    
    public String getDescription() {
        return description;
    }
    
    public void setDescription(String description) {
        this.description = description;
    }
    
    public ApprovalType getApprovalType() {
        return approvalType;
    }
    
    public void setApprovalType(ApprovalType approvalType) {
        this.approvalType = approvalType;
    }
    
    public ApprovalStatus getStatus() {
        return status;
    }
    
    public void setStatus(ApprovalStatus status) {
        this.status = status;
    }
    
    public String getRequiredRoles() {
        return requiredRoles;
    }
    
    public void setRequiredRoles(String requiredRoles) {
        this.requiredRoles = requiredRoles;
    }
    
    public Boolean getAllowSelfApproval() {
        return allowSelfApproval;
    }
    
    public void setAllowSelfApproval(Boolean allowSelfApproval) {
        this.allowSelfApproval = allowSelfApproval;
    }
    
    public String getApprovedBy() {
        return approvedBy;
    }
    
    public void setApprovedBy(String approvedBy) {
        this.approvedBy = approvedBy;
    }
    
    public String getApprovalComment() {
        return approvalComment;
    }
    
    public void setApprovalComment(String approvalComment) {
        this.approvalComment = approvalComment;
    }
    
    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
    
    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
    
    public LocalDateTime getCompletedAt() {
        return completedAt;
    }
    
    public void setCompletedAt(LocalDateTime completedAt) {
        this.completedAt = completedAt;
    }
    
    public LocalDateTime getExpiresAt() {
        return expiresAt;
    }
    
    public void setExpiresAt(LocalDateTime expiresAt) {
        this.expiresAt = expiresAt;
    }
    
    public String getContextData() {
        return contextData;
    }
    
    public void setContextData(String contextData) {
        this.contextData = contextData;
    }
    
    @JsonRawValue
    public String getInputSummary() {
        return inputSummary;
    }

    public void setInputSummary(String inputSummary) {
        this.inputSummary = inputSummary;
    }

    public String getInputData() {
        return inputData;
    }
    
    public void setInputData(String inputData) {
        this.inputData = inputData;
    }
    
    public boolean isPending() {
        return ApprovalStatus.PENDING.equals(this.status);
    }
    
    public boolean isApproved() {
        return ApprovalStatus.APPROVED.equals(this.status);
    }
    
    public boolean isRejected() {
        return ApprovalStatus.REJECTED.equals(this.status);
    }
    
    public boolean isExpired() {
        return expiresAt != null && LocalDateTime.now().isAfter(expiresAt);
    }
    
    public boolean canBeApprovedBy(String username, String userTenantId) {
        if (!this.tenantId.equals(userTenantId)) {
            return false;
        }
        
        if (this.requestedBy.equals(username) && !this.allowSelfApproval) {
            return false;
        }
        
        return isPending() && !isExpired();
    }
}
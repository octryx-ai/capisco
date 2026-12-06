package ai.octryx.capisco.workflow.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.instance.InstanceRole;
import ai.octryx.capisco.instance.TaskLease;
import ai.octryx.capisco.workflow.engine.WorkflowGraphEngine;
import ai.octryx.capisco.workflow.model.ApprovalStatus;
import ai.octryx.capisco.workflow.model.ApprovalType;
import ai.octryx.capisco.workflow.model.WorkflowApproval;
import ai.octryx.capisco.workflow.repository.WorkflowApprovalRepository;
import ai.octryx.capisco.workflow.repository.WorkflowVersionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Approval requests of approval nodes: creation, decisions, expiry and resuming the paused workflow.
 */
@Service
public class ApprovalService {

    private static final Logger logger = LoggerFactory.getLogger(ApprovalService.class);

    private final WorkflowApprovalRepository approvalRepository;
    private final ObjectMapper objectMapper;
    private final ApprovalResumer resumer;

    @Autowired(required = false)
    private InstanceRole instanceRole;

    @Autowired(required = false)
    private TaskLease taskLease;

    @Autowired(required = false)
    @Lazy
    private WorkflowService workflowServiceForHistory;

    @Autowired(required = false)
    @Lazy
    private ai.octryx.capisco.security.RepositoryUserDetailsService users;

    @Autowired
    public ApprovalService(WorkflowApprovalRepository approvalRepository,
                           ObjectMapper objectMapper,
                           WorkflowVersionRepository versionRepository,
                           @Lazy WorkflowGraphEngine graphEngine) {
        this.approvalRepository = approvalRepository;
        this.objectMapper = objectMapper;
        this.resumer = new ApprovalResumer(versionRepository, objectMapper, graphEngine,
                () -> workflowServiceForHistory, new ApprovalRunIdentity(() -> users));
    }

    /** Runs in its own transaction so the suspension record survives a failing caller transaction. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public WorkflowApproval createApprovalRequest(
            Long workflowId,
            Integer workflowVersion,
            String nodeId,
            String tenantId,
            String requestedBy,
            Map<String, Object> configuration,
            Map<String, Object> contextData,
            Map<String, Object> inputData) {
        try {
            String approvalId = UUID.randomUUID().toString();
            WorkflowApproval approval = new WorkflowApproval(
                    approvalId, workflowId, workflowVersion, nodeId, tenantId, requestedBy);

            Map<String, Object> vars = runVariables(contextData, inputData);
            approval.setTitle(ApprovalTexts.title(configuration, vars));
            approval.setDescription(ApprovalTexts.description(configuration, vars));
            approval.setInputSummary(objectMapper.writeValueAsString(
                    ApprovalTexts.summary(configuration, vars, inputData)));
            String typeStr = (String) configuration.getOrDefault("approvalType", "REVIEW");
            approval.setApprovalType(ApprovalType.valueOf(typeStr.toUpperCase()));

            @SuppressWarnings("unchecked")
            List<String> roles = (List<String>) configuration.get("requiredRoles");
            if (roles != null && !roles.isEmpty()) {
                approval.setRequiredRoles(objectMapper.writeValueAsString(roles));
            }
            approval.setAllowSelfApproval((Boolean) configuration.getOrDefault("allowSelfApproval", false));

            Integer expirationHours = (Integer) configuration.get("expirationHours");
            if (expirationHours != null && expirationHours > 0) {
                approval.setExpiresAt(LocalDateTime.now().plusHours(expirationHours));
            }
            approval.setContextData(objectMapper.writeValueAsString(contextData));
            approval.setInputData(objectMapper.writeValueAsString(inputData));

            WorkflowApproval saved = approvalRepository.save(approval);
            logger.info("Created approval request {} for workflow {} node {} by user {}",
                    approvalId, workflowId, nodeId, requestedBy);
            return saved;
        } catch (Exception e) {
            logger.error("Failed to create approval request for workflow {} node {}: {}",
                    workflowId, nodeId, e.getMessage(), e);
            throw new RuntimeException("Failed to create approval request", e);
        }
    }

    /** The run's variables from the suspension context; without them the input alone. */
    @SuppressWarnings("unchecked")
    private static Map<String, Object> runVariables(Map<String, Object> contextData, Map<String, Object> inputData) {
        if (contextData != null && contextData.get("vars") instanceof Map<?, ?> vars) {
            return (Map<String, Object>) vars;
        }
        return inputData != null ? inputData : Map.of();
    }

    public Optional<WorkflowApproval> getApproval(String approvalId) {
        return approvalRepository.findByApprovalId(approvalId);
    }

    public List<WorkflowApproval> getPendingApprovals(String tenantId) {
        return approvalRepository.findPendingByTenant(tenantId);
    }

    /** Pending approvals of the tenant that this user may decide. */
    public List<WorkflowApproval> getApprovableByUser(String tenantId, String username, List<String> userRoles) {
        return approvalRepository.findApprovableByUser(tenantId, username, LocalDateTime.now()).stream()
                .filter(approval -> canUserApprove(approval, username, userRoles))
                .toList();
    }

    /** The user must pass the approval's own checks and hold one of its required roles, if any. */
    public boolean canUserApprove(WorkflowApproval approval, String username, List<String> userRoles) {
        try {
            if (!approval.canBeApprovedBy(username, approval.getTenantId())) {
                return false;
            }
            if (approval.getRequiredRoles() != null && !approval.getRequiredRoles().isEmpty()) {
                List<String> requiredRoles = objectMapper.readValue(
                        approval.getRequiredRoles(), new TypeReference<List<String>>() {});
                return userRoles.stream().anyMatch(requiredRoles::contains);
            }
            return true;
        } catch (Exception e) {
            logger.error("Error checking user approval permissions: {}", e.getMessage(), e);
            return false;
        }
    }

    @Transactional
    public boolean approveRequest(String approvalId, String approvedBy, String comment,
                                  String tenantId, List<String> userRoles) {
        return decide(approvalId, approvedBy, comment, userRoles, ApprovalStatus.APPROVED, "approved");
    }

    @Transactional
    public boolean rejectRequest(String approvalId, String rejectedBy, String comment,
                                 String tenantId, List<String> userRoles) {
        return decide(approvalId, rejectedBy, comment, userRoles, ApprovalStatus.REJECTED, "rejected");
    }

    private boolean decide(String approvalId, String user, String comment, List<String> userRoles,
                           ApprovalStatus status, String handle) {
        try {
            Optional<WorkflowApproval> optApproval = approvalRepository.findByApprovalId(approvalId);
            if (optApproval.isEmpty()) {
                logger.warn("Approval not found: {}", approvalId);
                return false;
            }
            WorkflowApproval approval = optApproval.get();
            if (!canUserApprove(approval, user, userRoles)) {
                logger.warn("User {} cannot {} request {}", user,
                        status == ApprovalStatus.APPROVED ? "approve" : "reject", approvalId);
                return false;
            }
            approval.setStatus(status);
            approval.setApprovedBy(user);
            approval.setApprovalComment(comment);
            approval.setCompletedAt(LocalDateTime.now());
            approvalRepository.save(approval);
            logger.info("Approval {} {} by {}", approvalId, handle, user);

            resumer.resumeAsync(approval, handle);
            return true;
        } catch (Exception e) {
            logger.error("Failed to {} request {}: {}",
                    status == ApprovalStatus.APPROVED ? "approve" : "reject", approvalId, e.getMessage(), e);
            return false;
        }
    }

    public List<WorkflowApproval> getMyRequests(String username, String tenantId) {
        return approvalRepository.findByRequestedByAndTenant(username, tenantId);
    }

    public Map<String, Object> getApprovalStats(String tenantId, String username, List<String> userRoles) {
        Map<String, Object> stats = new HashMap<>();
        stats.put("totalPending", approvalRepository.countPendingByTenant(tenantId));
        stats.put("actionableByMe", approvalRepository.countApprovableByUser(tenantId, username, LocalDateTime.now()));
        stats.put("pendingCount", countByStatus(tenantId, ApprovalStatus.PENDING));
        stats.put("approvedCount", countByStatus(tenantId, ApprovalStatus.APPROVED));
        stats.put("rejectedCount", countByStatus(tenantId, ApprovalStatus.REJECTED));
        return stats;
    }

    private int countByStatus(String tenantId, ApprovalStatus status) {
        return approvalRepository.findByTenantIdAndStatusOrderByCreatedAtDesc(tenantId, status).size();
    }

    @Scheduled(fixedRate = 300000)
    @Transactional
    public void markExpiredApprovals() {
        once("ApprovalService.markExpiredApprovals", 300L, this::markExpiredApprovalsNow);
    }

    /** Called only by the instance holding the lease. */
    void markExpiredApprovalsNow() {
        try {
            List<WorkflowApproval> expired = approvalRepository.findExpiredApprovals(LocalDateTime.now());
            for (WorkflowApproval approval : expired) {
                approval.setStatus(ApprovalStatus.EXPIRED);
                approval.setCompletedAt(LocalDateTime.now());
                approvalRepository.save(approval);
                logger.info("Marked approval {} as expired", approval.getApprovalId());
                resumer.resumeAsync(approval, "expired");
            }
            if (!expired.isEmpty()) {
                logger.info("Marked {} approvals as expired", expired.size());
            }
        } catch (Exception e) {
            logger.error("Error marking expired approvals: {}", e.getMessage(), e);
        }
    }

    private void once(String task, long everySeconds, Runnable work) {
        ScheduledOnce.run(instanceRole, taskLease, task, everySeconds, work);
    }
}

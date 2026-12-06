package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.model.WorkflowApproval;
import ai.octryx.capisco.workflow.service.ApprovalMembership;
import ai.octryx.capisco.workflow.service.ApprovalService;
import ai.octryx.capisco.workflow.service.TenantResolver;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import ai.octryx.capisco.tenant.ApprovalTenantRule;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.security.access.AccessDeniedException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * REST API for workflow approvals: list pending/actionable approvals,
 * approve or reject them and query approval statistics.
 */
@RestController
@RequestMapping("/api/workflow/approvals")
@PreAuthorize("isAuthenticated()")
public class WorkflowApprovalController {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowApprovalController.class);

    private final ApprovalService approvalService;
    private final TenantContextService tenants;
    private static final ObjectMapper JSON = new ObjectMapper();

    public WorkflowApprovalController(ApprovalService approvalService, TenantContextService tenants) {
        this.approvalService = approvalService;
        this.tenants = tenants;
    }

    private ApprovalMembership membership;

    /** Optional so that plain unit tests can build the controller; without it only the tenant rule shows requests. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setMembership(ApprovalMembership membership) {
        this.membership = membership;
    }

    /**
     * A run held to tenants is visible when the caller covers them all. A run held to none is for approvers of its
     * workspace; an unrestricted run only where the installation has at most one tenant ({@link ApprovalTenantRule}).
     */
    private boolean visible(WorkflowApproval approval) {
        if (approval == null) return false;
        var reach = ApprovalTenantRule.reach(tenants.visibleTenantIdsOrNone(), runScope(approval), tenants::tenantCount);
        return reach == ApprovalTenantRule.Reach.VISIBLE
                || reach == ApprovalTenantRule.Reach.MEMBERS && membership != null && membership.belongs(approval);
    }

    @SuppressWarnings("unchecked")
    static TenantScopeSnapshot runScope(WorkflowApproval approval) {
        try {
            Map<String, Object> data = approval.getContextData() == null ? Map.of()
                    : JSON.readValue(approval.getContextData(), Map.class);
            Object context = data.get("context");
            return TenantScopeSnapshot.fromContext(context instanceof Map<?, ?> m ? (Map<String, Object>) m : data);
        } catch (Exception unreadable) {
            return TenantScopeSnapshot.nobody();
        }
    }

    private List<WorkflowApproval> visibleOnly(List<WorkflowApproval> approvals) {
        return approvals == null ? List.of() : approvals.stream().filter(this::visible).toList();
    }

    private void requireVisible(String approvalId) {
        if (approvalService.getApproval(approvalId).filter(this::visible).isEmpty()) {
            throw new AccessDeniedException("Approval " + approvalId + " is outside your tenants.");
        }
    }

    /** All pending approvals of the tenant. */
    @GetMapping("/pending")
    public ResponseEntity<List<WorkflowApproval>> getPendingApprovals() {
        return ResponseEntity.ok(visibleOnly(approvalService.getPendingApprovals(TenantResolver.resolveTenant())));
    }

    /** Approvals the current user can act on (filtered by roles). */
    @GetMapping("/actionable")
    public ResponseEntity<List<WorkflowApproval>> getActionableApprovals(Authentication authentication) {
        return ResponseEntity.ok(visibleOnly(approvalService.getApprovableByUser(
                TenantResolver.resolveTenant(), authentication.getName(), rolesOf(authentication))));
    }

    /** Approvals requested by the current user. */
    @GetMapping("/my-requests")
    public ResponseEntity<List<WorkflowApproval>> getMyRequests(Authentication authentication) {
        return ResponseEntity.ok(approvalService.getMyRequests(authentication.getName(), TenantResolver.resolveTenant()));
    }

    /** Approval statistics for the tenant - for a restricted caller counted over their visible approvals only. */
    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> getStats(Authentication authentication) {
        if (!tenants.restrictedCaller()) {
            return ResponseEntity.ok(approvalService.getApprovalStats(
                    TenantResolver.resolveTenant(), authentication.getName(), rolesOf(authentication)));
        }
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalPending", visibleOnly(approvalService.getPendingApprovals(TenantResolver.resolveTenant())).size());
        stats.put("actionableByMe", visibleOnly(approvalService.getApprovableByUser(
                TenantResolver.resolveTenant(), authentication.getName(), rolesOf(authentication))).size());
        return ResponseEntity.ok(stats);
    }

    /** Get a single approval by ID. */
    @GetMapping("/{approvalId}")
    public ResponseEntity<?> getApproval(@PathVariable String approvalId) {
        return approvalService.getApproval(approvalId)
                .<ResponseEntity<?>>map(a -> {
                    if (!visible(a)) throw new AccessDeniedException("Approval " + approvalId + " is outside your tenants.");
                    return ResponseEntity.ok(a);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /** Approve a pending approval; the workflow continues along the "approved" path. */
    @PostMapping("/{approvalId}/approve")
    public ResponseEntity<Map<String, Object>> approve(@PathVariable String approvalId,
                                                       @RequestBody(required = false) Map<String, String> body,
                                                       Authentication authentication) {
        requireVisible(approvalId);
        String comment = body != null ? body.get("comment") : null;
        boolean ok = approvalService.approveRequest(approvalId, authentication.getName(), comment,
                TenantResolver.resolveTenant(), rolesOf(authentication));
        logger.info("Approval {} approve requested by {}: {}", approvalId, authentication.getName(), ok);
        if (!ok) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Approval not found, expired or you are not allowed to approve it"));
        }
        return ResponseEntity.ok(Map.of("success", true, "approvalId", approvalId, "status", "APPROVED"));
    }

    /** Reject a pending approval; the workflow continues along the "rejected" path if connected. */
    @PostMapping("/{approvalId}/reject")
    public ResponseEntity<Map<String, Object>> reject(@PathVariable String approvalId,
                                                      @RequestBody(required = false) Map<String, String> body,
                                                      Authentication authentication) {
        requireVisible(approvalId);
        String comment = body != null ? body.get("comment") : null;
        boolean ok = approvalService.rejectRequest(approvalId, authentication.getName(), comment,
                TenantResolver.resolveTenant(), rolesOf(authentication));
        logger.info("Approval {} reject requested by {}: {}", approvalId, authentication.getName(), ok);
        if (!ok) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Approval not found, expired or you are not allowed to reject it"));
        }
        return ResponseEntity.ok(Map.of("success", true, "approvalId", approvalId, "status", "REJECTED"));
    }

    private List<String> rolesOf(Authentication authentication) {
        return authentication.getAuthorities().stream()
                .map(a -> a.getAuthority().replaceFirst("^ROLE_", ""))
                .toList();
    }
}

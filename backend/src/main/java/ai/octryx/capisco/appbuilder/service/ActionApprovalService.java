package ai.octryx.capisco.appbuilder.service;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.appbuilder.model.AppBuilderActionApproval;
import ai.octryx.capisco.appbuilder.model.AppBuilderActionApproval.Status;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.AppBuilderActionApprovalRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Four-eyes approvals for action buttons, enforced on the execution path: requesters never decide their own request,
 * approvers need the configured role (ADMIN always). On approval the button is read fresh from the published layout
 * and run on the server; a workflow runs with the input captured when the request was raised.
 */
@Service
public class ActionApprovalService {

    private static final Logger log = LoggerFactory.getLogger(ActionApprovalService.class);

    private final AppBuilderActionApprovalRepository approvalRepo;
    private final AppBuilderPageRepository pageRepo;
    private final AppBuilderPageVersionRepository verRepo;
    private final AppBuilderPageAccessService access;
    private final ApprovalActionExecutor executor;
    private final ApprovalButtonLookup buttons;

    public ActionApprovalService(AppBuilderActionApprovalRepository approvalRepo,
                                 AppBuilderPageRepository pageRepo,
                                 AppBuilderPageVersionRepository verRepo,
                                 AppBuilderPageAccessService access,
                                 ApprovalActionExecutor executor) {
        this.approvalRepo = approvalRepo;
        this.pageRepo = pageRepo;
        this.verRepo = verRepo;
        this.access = access;
        this.executor = executor;
        this.buttons = new ApprovalButtonLookup(pageRepo, verRepo);
    }

    private ai.octryx.capisco.tenant.TenantContextService tenants;
    private ai.octryx.capisco.user.UserRepository users;

    /** Optional so that plain unit tests can build the service; in the application both are always there. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setTenantScope(ai.octryx.capisco.tenant.TenantContextService tenants,
                        ai.octryx.capisco.user.UserRepository users) {
        this.tenants = tenants;
        this.users = users;
    }

    /**
     * Tenant scope of a request: a decider held to tenants decides requests of people whose whole scope lies within
     * them. A requester held to no tenant, or unrestricted in an installation with at most one tenant, carries no
     * tenant-scoped data: then viewing the page is enough ({@link ai.octryx.capisco.tenant.ApprovalTenantRule}).
     */
    private boolean withinScope(AppBuilderActionApproval a) {
        if (tenants == null || users == null || !tenants.restrictedCaller()) return true;
        var requester = users.findByUsername(a.getRequestedBy())
                .map(tenants::scopeOf)
                .orElse(ai.octryx.capisco.tenant.TenantScopeSnapshot.nobody());
        var reach = ai.octryx.capisco.tenant.ApprovalTenantRule.reach(tenants.visibleTenantIdsOrNone(), requester,
                tenants::tenantCount);
        return reach == ai.octryx.capisco.tenant.ApprovalTenantRule.Reach.VISIBLE
                || reach == ai.octryx.capisco.tenant.ApprovalTenantRule.Reach.MEMBERS && access.can(a.getPageId(), Permission.VIEW);
    }

    /**
     * Raises a request. For a workflow button the run input is built here from the stored button, the request and
     * the signed-in user, and stored with the request ({@link ApprovalWorkflowInput}).
     */
    @Transactional
    public AppBuilderActionApproval create(Long pageId, String componentId, String buttonId,
                                           List<Map<String, Object>> rows, Map<String, Object> inputs,
                                           Map<String, String> params, Map<String, String> filters) {
        String user = access.currentUsername();
        if (user == null) throw new AccessDeniedException("Not signed in");
        access.require(pageId, Permission.VIEW);

        JsonNode button = resolveButton(pageId, buttonId);
        if (button == null) {
            throw new IllegalArgumentException("Button '" + buttonId + "' does not exist in the layout of page " + pageId);
        }
        if (!button.path("requiresApproval").asBoolean(false)) {
            throw new IllegalArgumentException("Button '" + buttonId + "' does not require approval");
        }

        String actionType = button.path("actionType").asText("workflow");
        Map<String, Object> workflowInput = "workflow".equals(actionType)
                ? ApprovalWorkflowInput.capture(button, new ApprovalWorkflowInput.RequestContext(
                        rows, inputs, params, filters, user, access.currentRoles()))
                : null;

        AppBuilderActionApproval a = new AppBuilderActionApproval();
        a.setPageId(pageId);
        a.setComponentId(componentId);
        a.setButtonId(buttonId);
        a.setButtonLabel(button.path("label").asText(buttonId));
        a.setActionType(actionType);
        a.setApproverRole(button.path("approverRole").asText(null));
        a.setRequestedBy(user);
        a.setPayloadJson(ApprovalPayload.write(rows, inputs, workflowInput,
                new ApprovalActionExecutor.PageValues(params, filters)));
        AppBuilderActionApproval saved = approvalRepo.save(a);
        log.info("Approval request {} created: page {}, button '{}', by '{}', role '{}'",
                saved.getId(), pageId, buttonId, user, saved.getApproverRole());
        return saved;
    }

    /** Page parameters or filters of a request as the browser sent them: plain values under plain names only. */
    public static Map<String, String> contextValues(Object raw) {
        Map<String, String> out = new LinkedHashMap<>();
        if (!(raw instanceof Map<?, ?> map)) return out;
        map.forEach((key, value) -> {
            if (key instanceof String name && name.matches("[A-Za-z0-9_.-]{1,100}")
                    && (value instanceof String || value instanceof Number || value instanceof Boolean)) {
                out.put(name, String.valueOf(value));
            }
        });
        return out;
    }

    /** Own requests (last 100) and those the user may decide; ADMIN sees everything. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> queue(String statusFilter) {
        String user = access.currentUsername();
        boolean admin = access.isAdmin();

        List<AppBuilderActionApproval> all = statusFilter != null && !statusFilter.isBlank()
                ? approvalRepo.findByStatusOrderByRequestedAtDesc(Status.valueOf(statusFilter.trim().toUpperCase()))
                : approvalRepo.findTop100ByOrderByRequestedAtDesc();

        List<Map<String, Object>> out = new ArrayList<>();
        for (AppBuilderActionApproval a : all) {
            boolean own = user != null && user.equalsIgnoreCase(a.getRequestedBy());
            boolean decidable = canDecide(a, user);
            if (!admin && !own && !decidable) continue;
            out.add(toMap(a, decidable, own));
        }
        return out;
    }

    /** Open requests per button of a page the caller may view, counting only requests within the caller's tenants. */
    @Transactional(readOnly = true)
    public Map<String, Long> pendingCounts(Long pageId) {
        access.require(pageId, Permission.VIEW);
        String user = access.currentUsername();
        Map<String, Long> counts = new LinkedHashMap<>();
        for (AppBuilderActionApproval a : approvalRepo.findByPageIdAndStatus(pageId, Status.PENDING)) {
            boolean own = user != null && user.equalsIgnoreCase(a.getRequestedBy());
            if (!own && !withinScope(a)) continue;
            counts.merge(a.getButtonId(), 1L, Long::sum);
        }
        return counts;
    }

    @Transactional
    public Map<String, Object> approve(Long id, String comment) {
        AppBuilderActionApproval a = requireDecidable(id);
        String user = access.currentUsername();

        // Configuration fresh from the layout, not from the request.
        JsonNode button = resolveButton(a.getPageId(), a.getButtonId());
        if (button == null || !button.path("requiresApproval").asBoolean(false)) {
            a.setStatus(Status.FAILED);
            a.setDecidedBy(user);
            a.setDecidedAt(LocalDateTime.now());
            a.setDecisionComment(comment);
            a.setResultJson("{\"error\":\"The button no longer exists or no longer requires approval\"}");
            approvalRepo.save(a);
            throw new IllegalStateException("The button no longer exists in the layout of page " + a.getPageId());
        }
        // Role check against the current configuration, not the request's snapshot.
        String requiredRole = AppBuilderPagePermission.normalizeRole(button.path("approverRole").asText(null));
        if (!access.isAdmin() && requiredRole != null && !requiredRole.isBlank()
                && !access.currentRoles().contains(requiredRole)) {
            throw new AccessDeniedException("Approval requires the role " + requiredRole);
        }

        Map<String, Object> row = ApprovalPayload.firstRow(a);
        Map<String, Object> inputs = ApprovalPayload.inputs(a);
        Map<String, Object> workflowInput = ApprovalPayload.workflowInput(a);

        a.setDecidedBy(user);
        a.setDecidedAt(LocalDateTime.now());
        a.setDecisionComment(comment);
        try {
            // Only an approved execution lets write and kv actions pass the endpoint-side policies.
            ApprovalExecutionContext.open(a.getId());
            Map<String, Object> result = executor.execute(button, row, inputs, workflowInput, a.getPageId(),
                    ApprovalPayload.pageValues(a));
            a.setStatus(Status.EXECUTED);
            a.setResultJson(ApprovalPayload.json(result));
            log.info("Approval {} executed by '{}' (requested by '{}')", id, user, a.getRequestedBy());
        } catch (Exception e) {
            a.setStatus(Status.FAILED);
            a.setResultJson(ApprovalPayload.errorJson(e.getMessage()));
            log.warn("Approval {} by '{}': execution failed: {}", id, user, e.getMessage());
        } finally {
            ApprovalExecutionContext.close();
        }
        approvalRepo.save(a);
        return toMap(a, false, false);
    }

    @Transactional
    public Map<String, Object> reject(Long id, String comment) {
        AppBuilderActionApproval a = requireDecidable(id);
        a.setStatus(Status.REJECTED);
        a.setDecidedBy(access.currentUsername());
        a.setDecidedAt(LocalDateTime.now());
        a.setDecisionComment(comment);
        approvalRepo.save(a);
        log.info("Approval {} rejected by '{}' (requested by '{}')", id, a.getDecidedBy(), a.getRequestedBy());
        return toMap(a, false, false);
    }

    @Transactional
    public Map<String, Object> cancel(Long id) {
        AppBuilderActionApproval a = approvalRepo.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Request " + id + " not found"));
        String user = access.currentUsername();
        if (user == null || !user.equalsIgnoreCase(a.getRequestedBy())) {
            throw new AccessDeniedException("Only the requester can withdraw their request");
        }
        if (a.getStatus() != Status.PENDING) {
            throw new IllegalStateException("Request " + id + " is no longer open (" + a.getStatus() + ")");
        }
        a.setStatus(Status.CANCELLED);
        a.setDecidedBy(user);
        a.setDecidedAt(LocalDateTime.now());
        approvalRepo.save(a);
        return toMap(a, false, true);
    }

    /** Request open, decider is not the requester (ADMIN included), role matches. */
    private AppBuilderActionApproval requireDecidable(Long id) {
        AppBuilderActionApproval a = approvalRepo.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Request " + id + " not found"));
        String user = access.currentUsername();
        if (user == null) throw new AccessDeniedException("Not signed in");
        if (a.getStatus() != Status.PENDING) {
            throw new IllegalStateException("Request " + id + " is no longer open (" + a.getStatus() + ")");
        }
        if (user.equalsIgnoreCase(a.getRequestedBy())) {
            throw new AccessDeniedException("Four-eyes principle: one cannot decide one's own request");
        }
        if (!canDecide(a, user)) {
            throw new AccessDeniedException("Approval requires the role " + a.getApproverRole());
        }
        return a;
    }

    private boolean canDecide(AppBuilderActionApproval a, String user) {
        if (user == null) return false;
        if (user.equalsIgnoreCase(a.getRequestedBy())) return false; // never one's own request
        if (a.getStatus() != Status.PENDING) return false;
        if (access.isAdmin()) return true;
        if (!withinScope(a)) return false;
        String role = a.getApproverRole();
        if (role == null || role.isBlank()) return true; // no role configured -> any second user
        return access.currentRoles().contains(role);
    }

    /** The button configuration from the published layout, otherwise the newest revision. */
    @Transactional(readOnly = true)
    public JsonNode resolveButton(Long pageId, String buttonId) {
        return buttons.resolve(pageId, buttonId);
    }

    public Map<String, Object> toMap(AppBuilderActionApproval a, boolean canDecide, boolean own) {
        return ApprovalPayload.toMap(a, canDecide, own);
    }

    /** Current view of a request including canDecide/own for the caller. */
    @Transactional(readOnly = true)
    public Map<String, Object> view(Long id) {
        AppBuilderActionApproval a = approvalRepo.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Request " + id + " not found"));
        String user = access.currentUsername();
        boolean own = user != null && user.equalsIgnoreCase(a.getRequestedBy());
        boolean decidable = canDecide(a, user);
        // The same rule as the queue: own requests, requests one may decide, or an ADMIN. The view carries the
        // payload, so every other caller is refused.
        if (!access.isAdmin() && !own && !decidable && !(withinScope(a) && a.getStatus() != Status.PENDING
                && access.currentRoles().contains(a.getApproverRole()))) {
            throw new AccessDeniedException("Request " + id + " is not yours to see.");
        }
        return toMap(a, decidable, own);
    }
}

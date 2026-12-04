package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import ai.octryx.capisco.workflow.model.Workflow;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Builds the engine context of a run: workflow identity, tenant scope and the running user. */
@Component
class WorkflowExecutionContextFactory {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowExecutionContextFactory.class);

    private final TenantContextService tenants;

    WorkflowExecutionContextFactory(TenantContextService tenants) {
        this.tenants = tenants;
    }

    /**
     * "tenantId" is the caller-supplied multi-tenancy key for audit records; the tenant a write may target comes
     * only from the login via the session variables. The tenant scope is snapshotted because later delivery threads
     * have no security context.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> build(Workflow workflow, Integer version, Map<String, Object> inputData) {
        boolean systemRun = workflow.getExecutionKind() == Workflow.ExecutionKind.SYSTEM;
        Map<String, Object> context = new HashMap<>();
        context.put("workflowId", workflow.getId());
        context.put("workflowName", workflow.getName());
        context.put("workflowVersion", version);
        context.put("tenantId", TenantResolver.resolveTenant());
        context.put(TenantContextService.VARIABLE_SESSION, tenants.sessionVariables());
        context.put("tenantFilter", systemRun ? "OFF" : "AUTOMATIC");
        context.putAll((systemRun ? TenantScopeSnapshot.allTenants() : tenants.visibleTenantScope())
                .asContextEntries());

        String username = null;
        List<String> roles = new ArrayList<>();
        try {
            var auth = SecurityContextHolder.getContext().getAuthentication();
            boolean anonymous = auth instanceof AnonymousAuthenticationToken;
            if (auth != null && auth.isAuthenticated() && !anonymous) {
                username = auth.getName();
                roles = auth.getAuthorities().stream()
                        .map(a -> a.getAuthority().replaceFirst("^ROLE_", ""))
                        .collect(Collectors.toList());
            }
        } catch (Exception e) {
            logger.debug("No security context available");
        }
        // Internal calls without a JWT pass the user context in the request body.
        if (username == null && inputData != null) {
            Object bodyUsername = inputData.get("username");
            if (bodyUsername != null && !String.valueOf(bodyUsername).isBlank()) {
                username = String.valueOf(bodyUsername);
                if (inputData.get("userRoles") instanceof List) {
                    roles = ((List<Object>) inputData.get("userRoles")).stream()
                            .map(r -> String.valueOf(r).replaceFirst("^ROLE_", ""))
                            .collect(Collectors.toList());
                }
            }
        }
        context.put("username", username != null ? username : "system");
        context.put("userRoles", roles);
        return context;
    }
}

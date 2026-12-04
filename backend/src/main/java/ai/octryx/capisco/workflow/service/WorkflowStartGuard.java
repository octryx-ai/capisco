package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.workflow.model.Workflow;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Who may start a workflow: the system-run role check and the start node's allowed roles. */
final class WorkflowStartGuard {

    private WorkflowStartGuard() {
    }

    /** A system run processes all tenants, so a signed-in caller needs the SYSTEM role; headless triggers pass. */
    static void checkTrigger(Workflow workflow) {
        if (workflow.getExecutionKind() != Workflow.ExecutionKind.SYSTEM) {
            return;
        }
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            return;
        }
        String role = WorkflowService.ROLE_SYSTEM;
        boolean systemRole = auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(r -> ("ROLE_" + role).equals(r) || role.equals(r));
        if (!systemRole) {
            throw new AccessDeniedException(
                    "Workflow '" + workflow.getName() + "' is a system run and processes all tenants. "
                    + "Only the role " + role + " may trigger it - a signed-in user cannot, "
                    + "regardless of how it is started.");
        }
    }

    /**
     * Non-empty {@code allowedRoles} on the start node require one of them (case-insensitive, ROLE_ prefix optional).
     * Headless runs (user "system" without roles) are not user starts and stay allowed.
     */
    static void checkStartRoles(Workflow workflow, List<Map<String, Object>> nodes, Map<String, Object> context) {
        Map<String, Object> start = nodes == null ? null : nodes.stream()
                .filter(n -> "startNode".equals(n.get("type"))).findFirst().orElse(null);
        if (start == null || !(start.get("data") instanceof Map<?, ?> data)) return;
        if (!(data.get("allowedRoles") instanceof List<?> allowed) || allowed.isEmpty()) return;
        List<String> roles = context.get("userRoles") instanceof List<?> r
                ? r.stream().map(String::valueOf).toList() : List.of();
        if ("system".equals(context.get("username")) && roles.isEmpty()) return;
        Function<Object, String> norm = v -> String.valueOf(v).trim()
                .replaceFirst("(?i)^ROLE_", "").toUpperCase(Locale.ROOT);
        Set<String> held = roles.stream().map(norm).collect(Collectors.toSet());
        if (allowed.stream().map(norm).noneMatch(held::contains)) {
            throw new WorkflowStartDeniedException(workflow.getName());
        }
    }
}

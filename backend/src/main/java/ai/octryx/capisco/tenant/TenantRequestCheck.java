package ai.octryx.capisco.tenant;

import ai.octryx.capisco.user.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;

/** Checks a tenant id sent by the client against the session of {@link TenantContextService}. */
final class TenantRequestCheck {

    private static final Logger log = LoggerFactory.getLogger(TenantContextService.class);

    private final TenantContextService context;

    TenantRequestCheck(TenantContextService context) {
        this.context = context;
    }

    /** Cross-tenant callers may pick any tenant; others only their assignments and what lies below them. */
    Long resolve(Long requestedTenantId) {
        User user = context.getCurrentUser().orElseThrow(() ->
                new AccessDeniedException("No signed-in user - the tenant cannot be determined."));

        Tenant own = TenantAssignments.ownTenant(user);
        Long ownId = own != null ? own.getId() : null;

        if (context.reachesAllTenants(user)) {
            return requestedTenantId != null ? requestedTenantId : ownId;
        }
        if (ownId == null) {
            throw new AccessDeniedException("The user '" + user.getUsername()
                    + "' has no tenant assigned. Without a tenant, tenant-scoped data is not accessible"
                    + " - please assign a tenant or grant the ADMIN role.");
        }
        if (requestedTenantId != null && !ownId.equals(requestedTenantId)
                && context.subtree(TenantAssignments.assignments(user)).stream()
                        .noneMatch(t -> requestedTenantId.equals(t.getId()))) {
            log.warn("User '{}' (tenant {}) requested tenant {} - refused",
                    user.getUsername(), ownId, requestedTenantId);
            throw new AccessDeniedException("Access to tenant " + requestedTenantId
                    + " is not allowed. The user works in tenant " + ownId + ".");
        }
        return requestedTenantId != null ? requestedTenantId : ownId;
    }

    /** Text variant; non-numeric ids pass only for callers that reach every tenant. */
    String resolveText(String requestedTenantId) {
        String trimmed = requestedTenantId != null ? requestedTenantId.trim() : null;
        if (trimmed != null && trimmed.isEmpty()) {
            trimmed = null;
        }
        Long requested = null;
        if (trimmed != null) {
            try {
                requested = Long.valueOf(trimmed);
            } catch (NumberFormatException e) {
                if (context.reachesAllTenants()) {
                    return trimmed;
                }
                throw new AccessDeniedException("The tenant '" + trimmed
                        + "' cannot be checked against the signed-in user and is not allowed.");
            }
        }
        Long effective = context.resolveTenantId(requested);
        return effective != null ? String.valueOf(effective) : null;
    }
}

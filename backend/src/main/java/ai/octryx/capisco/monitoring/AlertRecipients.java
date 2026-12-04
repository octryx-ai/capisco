package ai.octryx.capisco.monitoring;

import ai.octryx.capisco.notification.NotificationTarget;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import ai.octryx.capisco.user.User;

import java.util.*;
import java.util.function.Function;

/**
 * Who hears of an alert - the tenant rule applied to monitoring (assigned tenants and below, platform
 * everything, fail closed):
 * <ul>
 *   <li>platform administrators (role ADMIN): every alert;</li>
 *   <li>a tenant's monitoring roles (configured, e.g. MONITORING_VIEWER): only alerts that carry a tenant label of a
 *       tenant in their visible subtree;</li>
 *   <li>an alert without a tenant label, or with a tenant key that names no tenant or several, reaches the platform administrators
 *       only.</li>
 * </ul>
 * Roles and assignments are read from the stored users; a role a token would carry is not inherited.
 */
final class AlertRecipients {

    record Recipients(List<NotificationTarget> admins, List<NotificationTarget> tenantUsers) {
        boolean none() {
            return admins.isEmpty() && tenantUsers.isEmpty();
        }
    }

    private AlertRecipients() {
    }

    static Recipients of(String tenantKey, Collection<User> users, Collection<Tenant> tenants,
                         Function<User, TenantScopeSnapshot> scopeOf, Set<String> tenantRoles) {
        Long root = tenants.stream().filter(t -> t.getParentId() == null && t.getId() != null)
                .map(Tenant::getId).min(Comparator.naturalOrder()).orElse(null);
        Tenant alertTenant = null;
        if (tenantKey != null) {
            var matches = tenants.stream().filter(t -> t.getExternalKey() != null && tenantKey.equals(t.getExternalKey().trim())).toList();
            if (matches.size() == 1) alertTenant = matches.getFirst();
        }
        var wanted = new HashSet<String>();
        for (String r : tenantRoles == null ? Set.<String>of() : tenantRoles) wanted.add(normal(r));
        wanted.remove("ADMIN");

        var admins = new ArrayList<NotificationTarget>();
        var scoped = new ArrayList<NotificationTarget>();
        for (User u : users) {
            if (u == null || !u.isActive() || u.getUsername() == null) continue;
            var roles = new HashSet<String>();
            for (String r : u.getRoles() == null ? Set.<String>of() : u.getRoles()) if (r != null) roles.add(normal(r));
            if (roles.contains("ADMIN")) {
                Long own = u.getAssignedTenant() != null ? u.getAssignedTenant().getId() : root;
                if (own != null) admins.add(new NotificationTarget(u.getUsername(), own));
                continue;
            }
            if (alertTenant == null || Collections.disjoint(roles, wanted)) continue;
            if (scopeOf.apply(u).includes(alertTenant.getId())) {
                scoped.add(new NotificationTarget(u.getUsername(), alertTenant.getId()));
            }
        }
        admins.sort(Comparator.comparing(NotificationTarget::username));
        scoped.sort(Comparator.comparing(NotificationTarget::username));
        return new Recipients(List.copyOf(admins), List.copyOf(scoped));
    }

    static String normal(String role) {
        return role.strip().replaceFirst("(?i)^ROLE_", "").toUpperCase(Locale.ROOT);
    }
}

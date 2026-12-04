package ai.octryx.capisco.tenant;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.user.User;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Role checks, tenant assignments and subtree walking for {@link TenantContextService}. */
final class TenantAssignments {

    static final String ADMIN_ROLE = "ADMIN";
    static final String ADMIN_AUTHORITY = "ROLE_ADMIN";
    static final String ALL_TENANTS_AUTHORITY = "ROLE_ALL_TENANTS";

    private TenantAssignments() {
    }

    static boolean hasAdminRole(User user) {
        Set<String> roles = user.getRoles();
        return roles != null && roles.contains(ADMIN_ROLE);
    }

    static boolean hasAllTenantsRole(User user) {
        Set<String> roles = user.getRoles();
        return roles != null && roles.contains(TenantContextService.ALL_TENANTS_ROLE);
    }

    /** Whether a stored user holds ADMIN or ALL_TENANTS, ignoring case and a {@code ROLE_} prefix. */
    static boolean storedRolesReachAll(User user) {
        Set<String> roles = new HashSet<>();
        if (user.getRoles() != null) {
            for (String role : user.getRoles()) {
                if (role != null) {
                    roles.add(role.strip().replaceFirst("(?i)^ROLE_", "").toUpperCase(Locale.ROOT));
                }
            }
        }
        return roles.contains(ADMIN_ROLE) || roles.contains(TenantContextService.ALL_TENANTS_ROLE);
    }

    /** Is one of these two names among the caller's authorities? */
    static boolean carries(String authority, String plain) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getAuthorities() == null) {
            return false;
        }
        for (GrantedAuthority granted : auth.getAuthorities()) {
            String name = granted.getAuthority();
            if (authority.equals(name) || plain.equals(name)) {
                return true;
            }
        }
        return false;
    }

    /** Own tenant: the direct assignment, otherwise the group tenant with the lowest id (deterministic). */
    static Tenant ownTenant(User user) {
        List<Tenant> assigned = assignments(user);
        return assigned.isEmpty() ? null : assigned.get(0);
    }

    /** Every assigned tenant: the direct one first, then each group tenant ordered by id, without repetition. */
    static List<Tenant> assignments(User user) {
        Map<Long, Tenant> byId = new LinkedHashMap<>();
        Tenant direct = user.getAssignedTenant();
        if (direct != null) {
            byId.put(direct.getId(), direct);
        }
        if (user.getGroups() != null) {
            user.getGroups().stream()
                    .map(Group::getTenant)
                    .filter(t -> t != null && t.getId() != null)
                    .sorted(Comparator.comparing(Tenant::getId))
                    .forEach(t -> byId.putIfAbsent(t.getId(), t));
        }
        return new ArrayList<>(byId.values());
    }

    /** The root including all descendants, breadth-first over {@code parent_id}. */
    static Set<Tenant> subtree(Iterable<Tenant> allTenants, Tenant root) {
        Map<Long, List<Tenant>> children = new HashMap<>();
        for (Tenant t : allTenants) {
            if (t.getParentId() != null) {
                children.computeIfAbsent(t.getParentId(), k -> new ArrayList<>()).add(t);
            }
        }
        Set<Tenant> seen = new LinkedHashSet<>();
        Deque<Tenant> queue = new ArrayDeque<>();
        queue.add(root);
        while (!queue.isEmpty()) {
            Tenant current = queue.poll();
            if (!seen.add(current)) {
                continue;
            }
            queue.addAll(children.getOrDefault(current.getId(), List.of()));
        }
        return seen;
    }
}

package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantFilterService;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * The page path's tenant filter with a signed-in user, as TenantBothPathsTest builds it: tenant tree Root(0) -> Group
 * (70) -> Northwind (71, below Group) and a foreign tenant (999). A user of 70 sees 70 and 71 - downward only.
 */
final class TenantScope {

    private User signedIn;

    /**
     * The statement as the page path sends it to the database: {@code DatasetQueryService.tenantFilter} is exactly this
     * call (the data source of the dataset, mode AUTOMATIC).
     */
    String scoped(String sql, Dataset dataset) {
        return filter().apply(sql, dataset.getDataSource(), TenantFilterService.Mode.AUTOMATIC);
    }

    void logIn(String name, Set<String> roles, long tenantId) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(name, "n/a",
                roles.stream().map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList()));
        User u = new User();
        u.setUsername(name);
        u.setRoles(new HashSet<>(roles));
        u.setGroups(new HashSet<>());
        u.setAssignedTenant(tenants().stream().filter(t -> t.getId() == tenantId).findFirst().orElse(null));
        signedIn = u;
    }

    void logOut() {
        SecurityContextHolder.clearContext();
        signedIn = null;
    }

    private TenantFilterService filter() {
        return new TenantFilterService(new TenantContextService(userStore(), tenantStore()), new SQLQueryModifier());
    }

    private static List<Tenant> tenants() {
        return List.of(tenant(1, "Root", null, "0"), tenant(70, "Group", 1L, "70"), tenant(71, "Northwind", 70L, "71"),
                tenant(999, "Foreign", 1L, "999"));
    }

    private static Tenant tenant(long id, String name, Long parent, String key) {
        Tenant t = new Tenant(name, parent);
        t.setId(id);
        t.setExternalKey(key);
        return t;
    }

    private UserRepository userStore() {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (p, m, a) -> "findByUsername".equals(m.getName()) && signedIn != null && signedIn.getUsername().equals(a[0])
                        ? Optional.of(signedIn) : standard(m.getReturnType()));
    }

    private TenantRepository tenantStore() {
        return (TenantRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{TenantRepository.class},
                (p, m, a) -> "findAll".equals(m.getName()) ? tenants() : standard(m.getReturnType()));
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}

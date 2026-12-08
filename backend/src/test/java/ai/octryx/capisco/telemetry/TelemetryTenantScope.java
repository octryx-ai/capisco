package ai.octryx.capisco.telemetry;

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

/** The page path's tenant filter with a signed-in user: Root(1) above the shops uk (10), eu (20) and zz (99). */
final class TelemetryTenantScope {

    private User signedIn;

    /**
     * The statement as the page path sends it to the database: {@code DatasetQueryService.tenantFilter} is exactly this
     * call (the data source of the dataset, mode AUTOMATIC).
     */
    String scoped(String sql, ai.octryx.capisco.datamanagement.datasource.model.DataSource source) {
        return filter().apply(sql, source, TenantFilterService.Mode.AUTOMATIC);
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
        return List.of(tenant(1, "Root", null, "0"), tenant(10, "UK shop", 1L, "uk"), tenant(20, "EU shop", 1L, "eu"),
                tenant(99, "Foreign", 1L, "zz"));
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

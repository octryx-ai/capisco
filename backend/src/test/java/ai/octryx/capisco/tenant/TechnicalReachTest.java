package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Reach across tenants without being an administrator. */
class TechnicalReachTest {

    private static final String COLUMN = "TENANT_ID";
    private static final String QUERY = "SELECT a FROM CASES t ORDER BY b";

    private User signedIn;
    private final List<Tenant> tenants = new ArrayList<>();

    @AfterEach
    void clearingTheContext() {
        SecurityContextHolder.clearContext();
        tenants.clear();
        signedIn = null;
    }

    // ------------------------------------------------------------- the reach

    @Test
    @DisplayName("ALL_TENANTS reaches every tenant without an own tenant assigned")
    void reachesEverythingWithoutATenantOfItsOwn() {
        tenant(1L, "north", null, "10");
        tenant(2L, "south", null, "20");
        logIn("ops-account", Set.of("USER", TenantContextService.ALL_TENANTS_ROLE), null);

        assertEquals(TenantContextService.DataAccess.ALL, service().dataAccess());
        assertTrue(service().visibleTenants().isEmpty(),
                "empty means unrestricted - not 'sees nothing'");
        assertEquals(QUERY,
                filter().apply(QUERY, source(COLUMN), TenantFilterService.Mode.AUTOMATIC),
                "an unrestricted caller's query is passed through unchanged");
    }

    @Test
    @DisplayName("The very same account without the role sees nothing at all")
    void withoutTheRoleTheSameAccountIsRefused() {
        tenant(1L, "north", null, "10");
        logIn("ops-account", Set.of("USER"), null);

        // Not "sees everything" and not "sees its own" - an account without a
        // tenant has no rows, and that is what makes the role above meaningful.
        assertEquals(TenantContextService.DataAccess.NO_TENANT_ASSIGNED, service().dataAccess());
    }

    @Test
    @DisplayName("With an own tenant the role still lifts the restriction to the subtree")
    void theRoleOutweighsAnAssignedSubtree() {
        Tenant north = tenant(1L, "north", null, "10");
        tenant(2L, "north-branch", 1L, "11");
        tenant(3L, "south", null, "20");

        logIn("ops-account", Set.of("USER"), north);
        assertEquals(TenantContextService.DataAccess.SUBTREE, service().dataAccess());
        assertEquals(Set.of("10", "11"), service().visibleTenantKeys().orElseThrow(),
                "without the role: own tenant plus descendants, and nothing else");

        logIn("ops-account", Set.of("USER", TenantContextService.ALL_TENANTS_ROLE), north);
        assertEquals(TenantContextService.DataAccess.ALL, service().dataAccess());
        assertTrue(service().visibleTenantKeys().isEmpty(),
                "with the role: no restriction, the assigned tenant no longer narrows it");
    }

    // ------------------------------------------- reach is not permission

    @Test
    @DisplayName("The role grants reach and NOT administrator permissions")
    void theRoleIsNotAdministration() {
        logIn("ops-account", Set.of("USER", TenantContextService.ALL_TENANTS_ROLE), null);

        // The whole point of a separate role.
        assertFalse(service().isCurrentUserAdmin(),
                "an account with reach is not thereby an administrator");
        assertTrue(service().reachesAllTenants(),
                "while the reach itself is open");
    }

    @Test
    @DisplayName("An administrator keeps the reach they always had")
    void administratorsAreUnchanged() {
        tenant(1L, "north", null, "10");
        logIn("boss", Set.of("USER", "ADMIN"), null);

        assertEquals(TenantContextService.DataAccess.ALL, service().dataAccess());
        assertTrue(service().isCurrentUserAdmin());
        assertTrue(service().reachesAllTenants());
    }

    // --------------------------------------------------- both directions

    @Test
    @DisplayName("The reach carries into writing, because both read the same answer")
    void writingUsesTheSameReach() {
        tenant(1L, "north", null, "10");
        tenant(2L, "south", null, "20");
        logIn("ops-account", Set.of("USER", TenantContextService.ALL_TENANTS_ROLE), null);

        // The write guard asks visibleTenantKeys(), the read filter asks visibleTenants() - both
        // end in the same decision.
        assertTrue(service().visibleTenantKeys(TenantKeyKind.DATA_ID).isEmpty());
        assertTrue(service().visibleTenantKeys(TenantKeyKind.property("partner_id")).isEmpty());
    }

    @Test
    @DisplayName("The role counts from the token as well as from the stored user")
    void bothWaysIn() {
        tenant(1L, "north", null, "10");

        // Through the token: an account that signs in carries the role as an authority. Through the
        // user: an internal caller that builds a context without one.
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("ops-account", "n/a",
                        List.of(new SimpleGrantedAuthority("ROLE_ALL_TENANTS"))));
        User stored = new User();
        stored.setUsername("ops-account");
        stored.setRoles(new HashSet<>(Set.of("USER")));
        stored.setGroups(new HashSet<>());
        this.signedIn = stored;
        assertTrue(service().reachesAllTenants(), "from the token alone");

        logIn("ops-account", Set.of("USER", TenantContextService.ALL_TENANTS_ROLE), null);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("ops-account", "n/a",
                        List.of(new SimpleGrantedAuthority("ROLE_USER"))));
        assertTrue(service().reachesAllTenants(), "from the stored user alone");
    }

    // ------------------------------------------------------------- helpers

    private TenantContextService service() {
        return new TenantContextService(userStore(), tenantStore());
    }

    private TenantFilterService filter() {
        return new TenantFilterService(service(), new SQLQueryModifier());
    }

    private DataSource source(String column) {
        DataSource ds = new DataSource();
        ds.setId(1L);
        ds.setName("check-source");
        ds.setTenantColumn(column);
        return ds;
    }

    private Tenant tenant(Long id, String name, Long parent, String dataValue) {
        Tenant t = new Tenant(name, parent);
        t.setId(id);
        t.setExternalKey(dataValue);
        tenants.add(t);
        return t;
    }

    private void logIn(String name, Set<String> roles, Tenant tenant) {
        Collection<SimpleGrantedAuthority> permissions = roles.stream()
                .map(r -> new SimpleGrantedAuthority("ROLE_" + r))
                .collect(Collectors.toList());
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(name, "n/a", permissions));

        User u = new User();
        u.setUsername(name);
        u.setRoles(new HashSet<>(roles));
        u.setGroups(new HashSet<>());
        u.setAssignedTenant(tenant);
        this.signedIn = u;
    }

    private UserRepository userStore() {
        return (UserRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (p, m, a) -> "findByUsername".equals(m.getName())
                        && signedIn != null && signedIn.getUsername().equals(a[0])
                        ? Optional.of(signedIn)
                        : standard(m.getReturnType()));
    }

    private TenantRepository tenantStore() {
        return (TenantRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{TenantRepository.class},
                (p, m, a) -> "findAll".equals(m.getName())
                        ? new ArrayList<>(tenants)
                        : standard(m.getReturnType()));
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }
}

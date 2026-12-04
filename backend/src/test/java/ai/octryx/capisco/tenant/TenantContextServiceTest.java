package ai.octryx.capisco.tenant;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Decision matrix for the tenant of a request. */
class TenantContextServiceTest {

    private static final Long OWN_TENANT = 7L;
    private static final Long FOREIGN_TENANT = 99L;

    private User currentUser;

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    // ---------------------------------------------------------------- Tests

    @Test
    @DisplayName("A user on a tenant with sub-tenants sees the whole subtree")
    void theSubtreeIsResolved() {
        // Regional: the user has to see North and South as well. That is the
        // normal case - most users sit on a tenant with sub-tenants.
        logInWithTenant(TREE.get(2L), false);

        Set<String> values = service().visibleTenantKeys().orElseThrow();
        assertEquals(Set.of("1", "2", "3"), values);
    }

    @Test
    @DisplayName("A user on a leaf tenant sees only themselves")
    void aLeafTenantStaysAlone() {
        logInWithTenant(TREE.get(3L), false);
        assertEquals(Set.of("2"), service().visibleTenantKeys().orElseThrow());
    }

    @Test
    @DisplayName("A user on the root sees everything")
    void theRootSeesEverything() {
        logInWithTenant(TREE.get(1L), false);
        assertEquals(Set.of("0", "1", "2", "3"), service().visibleTenantKeys().orElseThrow());
    }

    @Test
    @DisplayName("A tenant without a stored data value yields nothing - rather nothing than too much")
    void noVisibilityWithoutAKeyValue() {
        Tenant withoutValue = new Tenant("New", null);
        withoutValue.setId(42L);
        logInWithTenant(withoutValue, false);
        assertTrue(service().visibleTenantKeys().orElseThrow().isEmpty());
    }

    @Test
    @DisplayName("An ADMIN without an own tenant is not restricted")
    void adminWithoutTenantIsUnrestricted() {
        logInWithTenant(null, true);
        assertTrue(service().visibleTenants().isEmpty());
    }

    @Test
    @DisplayName("An ADMIN WITH an own tenant is not restricted either")
    void adminWithTenantIsUnrestricted() {
        // The ADMIN gets the rows of all tenants.
        logInWithTenant(TREE.get(3L), true);

        assertTrue(service().visibleTenants().isEmpty(),
                "an ADMIN with a tenant must not be restricted to that subtree");
        assertTrue(service().visibleTenantKeys().isEmpty(),
                "and therefore no value list for the row filter either");
    }

    @Test
    @DisplayName("The own tenant is still known all the same - it is the preselection")
    void adminKeepsHisOwnTenant() {
        // "No restriction" does not mean "no tenant of one's own". The user
        // interface preselects it; afterwards the ADMIN can switch to any other
        // one - or to "all".
        logInWithTenant(TREE.get(3L), true);

        assertEquals(Long.valueOf(3L), service().getCurrentTenantId());
    }

    @Test
    @DisplayName("A user without ADMIN requests a foreign tenant and is rejected")
    void aForeignTenantIsRejected() {
        TenantContextService svc = service(user("clerk", Set.of("USER"), OWN_TENANT));

        AccessDeniedException ex = assertThrows(AccessDeniedException.class,
                () -> svc.resolveTenantId(FOREIGN_TENANT));
        assertTrue(ex.getMessage().contains(String.valueOf(FOREIGN_TENANT)),
                "The message should name the refused tenant: " + ex.getMessage());
    }

    @Test
    @DisplayName("A user without ADMIN and without a parameter gets their own tenant")
    void withoutParametersYourOwnTenantApplies() {
        TenantContextService svc = service(user("clerk", Set.of("USER"), OWN_TENANT));

        assertEquals(OWN_TENANT, svc.resolveTenantId(null));
        assertEquals(OWN_TENANT, svc.getCurrentTenantId());
    }

    @Test
    @DisplayName("A user without ADMIN may send their own tenant along explicitly")
    void yourOwnTenantAsAParameterIsAllowed() {
        TenantContextService svc = service(user("clerk", Set.of("USER"), OWN_TENANT));

        assertEquals(OWN_TENANT, svc.resolveTenantId(OWN_TENANT));
    }

    @Test
    @DisplayName("An ADMIN may request a foreign tenant")
    void adminMayRequestAForeignTenant() {
        TenantContextService svc = service(user("boss", Set.of("ADMIN"), OWN_TENANT));

        assertEquals(FOREIGN_TENANT, svc.resolveTenantId(FOREIGN_TENANT));
    }

    @Test
    @DisplayName("An ADMIN without a parameter works in their own tenant")
    void adminWithoutParameterStaysInHisOwnTenant() {
        TenantContextService svc = service(user("boss", Set.of("ADMIN"), OWN_TENANT));

        assertEquals(OWN_TENANT, svc.resolveTenantId(null));
    }

    @Test
    @DisplayName("An existing ADMIN without a tenant sees everything (null = no filter) and is not locked out")
    void adminWithoutTenantSeesEverything() {
        TenantContextService svc = service(user("admin", Set.of("ADMIN"), null));

        assertNull(svc.resolveTenantId(null), "no tenant + ADMIN = no tenant filter");
        assertEquals(FOREIGN_TENANT, svc.resolveTenantId(FOREIGN_TENANT));
    }

    @Test
    @DisplayName("A user without a tenant and without ADMIN gets a clear rejection")
    void rejectedWithoutTenantAndWithoutAdmin() {
        TenantContextService svc = service(user("legacy_user", Set.of("USER"), null));

        AccessDeniedException withoutParameters = assertThrows(AccessDeniedException.class,
                () -> svc.resolveTenantId(null));
        assertTrue(withoutParameters.getMessage().contains("no tenant assigned"),
                "The message should name the cause: " + withoutParameters.getMessage());

        assertThrows(AccessDeniedException.class, () -> svc.resolveTenantId(OWN_TENANT));
    }

    @Test
    @DisplayName("Without a login there is no tenant")
    void rejectedWithoutLogin() {
        TenantContextService svc = service(null);

        assertThrows(AccessDeniedException.class, () -> svc.resolveTenantId(null));
        assertNull(svc.getCurrentTenantId());
    }

    @Test
    @DisplayName("If the direct assignment is missing, the tenant of the group applies for the time being")
    void theTenantFromTheGroupAsAFallback() {
        User u = user("group-user", Set.of("USER"), null);
        u.setGroups(new HashSet<>(List.of(group(OWN_TENANT))));
        TenantContextService svc = service(u);

        assertEquals(OWN_TENANT, svc.resolveTenantId(null));
        assertThrows(AccessDeniedException.class, () -> svc.resolveTenantId(FOREIGN_TENANT));
    }

    // ------------------------------------------------- Text variant

    @Test
    @DisplayName("Text variant: an empty parameter gives the own tenant, a foreign parameter is rejected")
    void theTextVariantFollowsTheSameRules() {
        TenantContextService svc = service(user("clerk", Set.of("USER"), OWN_TENANT));

        assertEquals("7", svc.resolveTenantIdText(null));
        assertEquals("7", svc.resolveTenantIdText("  "));
        assertEquals("7", svc.resolveTenantIdText("7"));
        assertThrows(AccessDeniedException.class, () -> svc.resolveTenantIdText("99"));
    }

    @Test
    @DisplayName("Text variant: an uncheckable key only for an ADMIN")
    void aNonNumericKeyIsAdminOnly() {
        assertThrows(AccessDeniedException.class,
                () -> service(user("clerk", Set.of("USER"), OWN_TENANT)).resolveTenantIdText("ACME"));

        assertEquals("ACME", service(user("boss", Set.of("ADMIN"), OWN_TENANT)).resolveTenantIdText("ACME"));
    }

    // --------------------------------------------------------------- Helpers

    /** Puts the user into the SecurityContext and returns them. */
    private User user(String username, Set<String> roles, Long tenantId) {
        Collection<SimpleGrantedAuthority> authorities = roles.stream()
                .map(r -> new SimpleGrantedAuthority("ROLE_" + r))
                .collect(Collectors.toList());
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "n/a", authorities));

        User u = new User();
        u.setUsername(username);
        u.setRoles(new HashSet<>(roles));
        u.setGroups(new HashSet<>());
        if (tenantId != null) {
            u.setAssignedTenant(tenant(tenantId));
        }
        return u;
    }

    private Tenant tenant(Long id) {
        Tenant t = new Tenant();
        t.setId(id);
        t.setName("Tenant " + id);
        return t;
    }

    private Group group(Long tenantId) {
        Group g = new Group();
        g.setId(1L);
        g.setTenant(tenant(tenantId));
        return g;
    }

    /**
     * Logs in a user with EXACTLY this tenant object - the subtree tests need the
     * stored data value that {@link #tenant(Long)} does not set.
     */
    private void logInWithTenant(Tenant tenant, boolean admin) {
        Set<String> roles = admin ? Set.of("ADMIN") : Set.of("USER");
        Collection<SimpleGrantedAuthority> authorities = roles.stream()
                .map(r -> new SimpleGrantedAuthority("ROLE_" + r))
                .collect(Collectors.toList());
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("reviewer_user", "n/a", authorities));

        User u = new User();
        u.setUsername("reviewer_user");
        u.setRoles(new HashSet<>(roles));
        u.setGroups(new HashSet<>());
        u.setAssignedTenant(tenant);
        this.currentUser = u;
    }

    /** The service for the most recently logged-in user. */
    private TenantContextService service() {
        return new TenantContextService(userRepo(), tenantRepo());
    }

    private TenantContextService service(User user) {
        this.currentUser = user;
        if (user == null) {
            SecurityContextHolder.clearContext();
        }
        return new TenantContextService(userRepo(), tenantRepo());
    }

    /**
     * Tenant tree for the tests:
     *
     *   1 Root (data value 0)
     *   +-- 2 Regional (1)
     *       +-- 3 North (2)
     *       +-- 4 South (3)
     */
    private static Tenant tenant(long id, String name, Long parent, String dataValue) {
        Tenant t = new Tenant(name, parent);
        t.setId(id);
        t.setExternalKey(dataValue);
        return t;
    }

    private static final java.util.Map<Long, Tenant> TREE = java.util.Map.of(
            1L, tenant(1, "Root", null, "0"),
            2L, tenant(2, "Regional", 1L, "1"),
            3L, tenant(3, "North", 2L, "2"),
            4L, tenant(4, "South", 2L, "3"));

    private TenantRepository tenantRepo() {
        return (TenantRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{TenantRepository.class},
                (proxy, method, args) -> {
                    if ("findAll".equals(method.getName())) {
                        return new java.util.ArrayList<>(TREE.values());
                    }
                    return defaultFor(method.getReturnType());
                });
    }

    private UserRepository userRepo() {
        return (UserRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class},
                (proxy, method, args) -> {
                    if ("findByUsername".equals(method.getName())) {
                        String name = (String) args[0];
                        return currentUser != null && currentUser.getUsername().equals(name)
                                ? Optional.of(currentUser)
                                : Optional.empty();
                    }
                    return defaultFor(method.getReturnType());
                });
    }

    private static Object defaultFor(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        if (type == void.class) return null;
        return null;
    }
}

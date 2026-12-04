package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * End to end: what does a logged-in user really see? What is checked is the path a page query takes
 * in production - from the user in the SecurityContext through the tenant subtree to the finished
 * SQL condition.
 */
class TenantEndToEndTest {

    private static final String COLUMN = "TENANT_ID";
    /** The main orders query of a page, shortened. */
    private static final String QUERY =
            "SELECT o.STATUS FROM ORDERS o"
            + " LEFT JOIN CUSTOMERS ci ON o.CUSTOMER_ID = ci.CUSTOMER_ID"
            + " AND o.TENANT_ID = ci.TENANT_ID"
            + " ORDER BY o.CREATED_AT DESC";

    private User signedIn;

    @AfterEach
    void clearingTheContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A business user on a leaf tenant sees only that tenant's data")
    void aLeafTenantSeesOnlyItself() {
        logIn("clerk", Set.of("USER"), tree().get(7L));

        String sql = service().tenantFilter(QUERY, dataset(COLUMN));

        assertTrue(sql.contains("o.TENANT_ID IN ('7')"), sql);
        // Before the sort order, otherwise the query is broken
        assertTrue(sql.indexOf("TENANT_ID IN") < sql.indexOf("ORDER BY"), sql);
    }

    @Test
    @DisplayName("A business user on a tenant with sub-tenants sees the subtree")
    void theSubtreeIsSeenAsWell() {
        logIn("teamlead", Set.of("USER"), tree().get(2L));   // Regional

        String sql = service().tenantFilter(QUERY, dataset(COLUMN));

        // Regional (1) including North (2) and South (3) - not Root, not the neighbour
        assertTrue(sql.contains("'1'") && sql.contains("'2'") && sql.contains("'3'"), sql);
        assertFalse(sql.contains("'0'"), "The parent tenant does NOT belong to it: " + sql);
        assertFalse(sql.contains("'7'"), "a neighbouring tenant does not belong here: " + sql);
    }

    @Test
    @DisplayName("A business user on the root sees all tenants")
    void theRootSeesEverything() {
        logIn("group_user", Set.of("USER"), tree().get(1L));      // Root

        String sql = service().tenantFilter(QUERY, dataset(COLUMN));

        for (String id : List.of("'0'", "'1'", "'2'", "'3'", "'7'")) {
            assertTrue(sql.contains(id), id + " is missing in " + sql);
        }
    }

    @Test
    @DisplayName("A tenant without a data id sees nothing - not everything")
    void nothingWithoutADataId() {
        Tenant withoutId = new Tenant("New tenant", null);
        withoutId.setId(999L);
        logIn("new", Set.of("USER"), withoutId);

        String sql = service().tenantFilter(QUERY, dataset(COLUMN));

        assertTrue(sql.contains("IN (NULL)"),
                "without a stored id nothing may pass: " + sql);
    }

    @Test
    @DisplayName("A data source without a tenant column is refused to a user, unchanged for an ADMIN")
    void noChangeWithoutATenantColumn() {
        logIn("clerk", Set.of("USER"), tree().get(7L));
        org.junit.jupiter.api.Assertions.assertThrows(
                ai.octryx.capisco.tenant.UnfilterableQueryException.class,
                () -> service().tenantFilter(QUERY, dataset(null)));
        logIn("admin", Set.of("ADMIN"), tree().get(7L));
        assertEquals(QUERY, service().tenantFilter(QUERY, dataset(null)));
    }

    @Test
    @DisplayName("An ADMIN works across tenants")
    void adminGetsNoFilter() {
        logIn("admin", Set.of("ADMIN"), tree().get(7L));
        assertEquals(QUERY, service().tenantFilter(QUERY, dataset(COLUMN)));
    }

    // --------------------------------------------------------------- Helpers

    private static Map<Long, Tenant> tree() {
        return Map.of(
                1L, tenant(1, "Root", null, "0"),
                2L, tenant(2, "Regional", 1L, "1"),
                3L, tenant(3, "North", 2L, "2"),
                4L, tenant(4, "South", 2L, "3"),
                7L, tenant(7, "Neighbour Co", 1L, "7"));
    }

    private static Tenant tenant(long id, String name, Long parent, String dataId) {
        Tenant t = new Tenant(name, parent);
        t.setId(id);
        t.setExternalKey(dataId);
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

    /** Data set on a data source that knows its tenant column (or does not). */
    private Dataset dataset(String tenantColumn) {
        DataSource source = new DataSource();
        source.setTenantColumn(tenantColumn);
        Dataset ds = new Dataset();
        ds.setDataSource(source);
        return ds;
    }

    private DatasetQueryService service() {
        UserRepository user = (UserRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (p, m, a) -> "findByUsername".equals(m.getName())
                        && signedIn != null && signedIn.getUsername().equals(a[0])
                        ? Optional.of(signedIn)
                        : standard(m.getReturnType()));

        TenantRepository tenants = (TenantRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{TenantRepository.class},
                (p, m, a) -> "findAll".equals(m.getName())
                        ? new java.util.ArrayList<>(tree().values())
                        : standard(m.getReturnType()));

        return new DatasetQueryService(null, null, null,
                new UserContextService(user),
                new SQLQueryModifier(),
                new ai.octryx.capisco.tenant.TenantFilterService(
                        new TenantContextService(user, tenants), new SQLQueryModifier()),
                null, null, null, null);
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}

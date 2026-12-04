package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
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
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Whoever may see nothing sees nothing - and learns why. */
class TenantDataAccessTest {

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

    // ------------------------------------ keep the two layers apart

    @Test
    @DisplayName("Logged in without a tenant: the query is rejected, NOT left unfiltered")
    void rejectedWithoutATenant() {
        logIn("newcomer", Set.of("USER"), null);

        NoTenantException ex = assertThrows(NoTenantException.class,
                () -> filter().apply(QUERY, source(COLUMN), TenantFilterService.Mode.AUTOMATIC));

        assertEquals(TenantContextService.KEY_NO_TENANT, ex.getKey(),
                "the i18n key has to travel along, otherwise the interface cannot translate");
    }

    @Test
    @DisplayName("A user without a tenant gets no rows, not the whole table")
    void withoutATenantItDoesNotReturnTheWholeTable() {
        logIn("newcomer", Set.of("USER"), null);

        // The documented bug was that the unchanged query came out here - that
        // is, all tenants.
        try {
            String result = filter().apply(QUERY, source(COLUMN), TenantFilterService.Mode.AUTOMATIC);
            assertNotEquals(QUERY, result,
                    "a user without a tenant must not get the query unfiltered");
        } catch (NoTenantException expected) {
            // This is how it should be: refuse loudly.
        }
    }

    @Test
    @DisplayName("Without a logged-in user the batch run stays unfiltered")
    void aBatchRunStaysUnfiltered() {
        // No SecurityContext - schedule, queue, batch. A batch processes all
        // tenants; if it were blocked here, nothing would run any more.
        assertEquals(QUERY,
                filter().apply(QUERY, source(COLUMN), TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("An ADMIN without a tenant stays exempt")
    void adminStaysExempt() {
        logIn("boss", Set.of("ADMIN"), null);

        assertEquals(QUERY,
                filter().apply(QUERY, source(COLUMN), TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("A tenant without a data id sees nothing, but gets no exception")
    void withoutADataIdItStaysNull() {
        // The assignment exists, only the data value is missing - a gap in the maintenance, not a
        // permission case.
        Tenant withoutValue = tenant(9L, "New", null, null);
        logIn("maintained", Set.of("USER"), withoutValue);

        String sql = filter().apply(QUERY, source(COLUMN), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(sql.contains("IN (NULL)"), sql);
        assertFalse(sql.equals(QUERY), "unfiltered would be wrong here");
    }

    // ------------------------------------------------ The reported state

    @Test
    @DisplayName("The DataAccess reports every situation - without throwing an exception")
    void dataAccessReportsTheSituation() {
        assertEquals(TenantContextService.DataAccess.NOT_SIGNED_IN, service().dataAccess());

        logIn("boss", Set.of("ADMIN"), null);
        assertEquals(TenantContextService.DataAccess.ALL, service().dataAccess());

        logIn("newcomer", Set.of("USER"), null);
        assertEquals(TenantContextService.DataAccess.NO_TENANT_ASSIGNED, service().dataAccess());

        logIn("maintained", Set.of("USER"), tenant(9L, "New", null, null));
        assertEquals(TenantContextService.DataAccess.NO_DATA_ID, service().dataAccess());

        logIn("clerk", Set.of("USER"), tenant(26L, "Partner Co", 1L, "T2"));
        assertEquals(TenantContextService.DataAccess.SUBTREE, service().dataAccess());
    }

    @Test
    @DisplayName("The reported state and the filter do not contradict each other")
    void theMessageMatchesTheFilter() {
        // Two versions of the same rule would be the real danger: the user
        // interface would report "all in order" while the filter blocks.
        logIn("newcomer", Set.of("USER"), null);

        assertEquals(TenantContextService.DataAccess.NO_TENANT_ASSIGNED, service().dataAccess());
        assertThrows(NoTenantException.class, () -> service().visibleTenants());
    }

    // ----------------------------- the right value range

    @Test
    @DisplayName("A source keyed by a tenant property filters with the property value, not with the data id")
    void aPropertySourceUsesThePropertyValue() {
        // Regional: data id 1, partner number 1001. The data id 1 is a VALID identifier in the
        // other data set - the one of Root.
        Tenant regional = tenant(2L, "Regional", 1L, "1");
        regional.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "1001");
        logIn("clerk", Set.of("USER"), regional);

        String sql = filter().apply(QUERY, propertySource(TenantKeyProperties.PARTNER_ID),
                TenantFilterService.Mode.AUTOMATIC);

        assertTrue(sql.contains("tenantid IN ('1001')"), sql);
        assertFalse(sql.contains("IN ('1')"), "the data id does not belong here: " + sql);
    }

    @Test
    @DisplayName("Without a setting the data id applies - the state of all other sources")
    void withoutASettingTheDataIdApplies() {
        Tenant regional = tenant(2L, "Regional", 1L, "1");
        regional.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "1001");
        logIn("clerk", Set.of("USER"), regional);

        String sql = filter().apply(QUERY, source(COLUMN), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(sql.contains("IN ('1')"), sql);
    }

    @Test
    @DisplayName("A tenant without an own property value stays invisible over there")
    void withoutAPropertyValueItIsInvisible() {
        // The safe direction: a tenant that was not adopted shows nothing,
        // instead of accidentally hitting a foreign identifier. An explicitly
        // empty value is the same.
        Tenant regional = tenant(2L, "Regional", 1L, "1");
        regional.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "");
        logIn("clerk", Set.of("USER"), regional);

        assertTrue(filter().apply(QUERY, propertySource(TenantKeyProperties.PARTNER_ID),
                TenantFilterService.Mode.AUTOMATIC).contains("IN (NULL)"));
    }

    @Test
    @DisplayName("A key property is not inherited: a child without an own value does not read its parent's rows")
    void aKeyPropertyIsNotInherited() {
        Tenant parent = tenant(2L, "Regional", null, "1");
        parent.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "1001");
        Tenant child = tenant(3L, "North", 2L, "2");
        logIn("clerk", Set.of("USER"), child);

        String sql = filter().apply(QUERY, propertySource(TenantKeyProperties.PARTNER_ID),
                TenantFilterService.Mode.AUTOMATIC);

        assertTrue(sql.contains("IN (NULL)"), sql);
        assertFalse(sql.contains("1001"), "the parent's number does not belong to the child: " + sql);
    }

    @Test
    @DisplayName("An undefined property fails closed: no rows, never unfiltered and never the data id")
    void anUnknownPropertyFailsClosed() {
        Tenant regional = tenant(2L, "Regional", 1L, "1");
        regional.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "1001");
        logIn("clerk", Set.of("USER"), regional);

        String sql = filter().apply(QUERY, propertySource("no_such_property"),
                TenantFilterService.Mode.AUTOMATIC);

        assertTrue(sql.contains("tenantid IN (NULL)"), sql);
        assertFalse(sql.contains("'1'"), sql);
        assertEquals(Set.of(), service().visibleTenantKeys(TenantKeyKind.property("no_such_property"))
                .orElseThrow());
    }

    @Test
    @DisplayName("Without the property definitions at all a property source matches no tenant")
    void withoutDefinitionsAPropertySourceMatchesNothing() {
        Tenant regional = tenant(2L, "Regional", 1L, "1");
        regional.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "1001");
        logIn("clerk", Set.of("USER"), regional);

        TenantContextService withoutDefinitions = new TenantContextService(userStore(), tenantStore());
        assertEquals(Set.of(), withoutDefinitions.visibleTenantKeys(
                TenantKeyKind.property(TenantKeyProperties.PARTNER_ID)).orElseThrow());
    }

    @Test
    @DisplayName("A list-valued property cannot be a key and fails closed")
    void aListPropertyFailsClosed() {
        Tenant regional = tenant(2L, "Regional", 1L, "1");
        regional.getPropertyValues().put(TenantKeyProperties.REGIONS_PROPERTY, "[\"1001\"]");
        logIn("clerk", Set.of("USER"), regional);

        assertTrue(filter().apply(QUERY, propertySource(TenantKeyProperties.REGIONS),
                TenantFilterService.Mode.AUTOMATIC).contains("IN (NULL)"));
    }

    @Test
    @DisplayName("A stored key kind that cannot be read (PROPERTY without key, a retired word) fails closed")
    void anUnreadableKindFailsClosed() {
        logIn("clerk", Set.of("USER"), tenant(2L, "Regional", 1L, "1"));

        DataSource withoutKey = source("tenantid");
        withoutKey.setTenantKeyKind(TenantKeyKind.PROPERTY_NAME);
        DataSource retired = source("tenantid");
        retired.setTenantKeyKind("SOMETHING_ELSE");

        for (DataSource ds : List.of(withoutKey, retired)) {
            String sql = filter().apply(QUERY, ds, TenantFilterService.Mode.AUTOMATIC);
            assertTrue(sql.contains("IN (NULL)"), sql);
            assertFalse(sql.contains("'1'"), "an unreadable kind is not the data id: " + sql);
        }
    }

    @Test
    @DisplayName("An administrator stays unrestricted on a property source")
    void anAdministratorIsUnrestrictedOnAPropertySource() {
        logIn("boss", Set.of("ADMIN"), null);

        assertTrue(service().visibleTenantKeys(TenantKeyKind.property(TenantKeyProperties.PARTNER_ID))
                .isEmpty());
    }

    @Test
    @DisplayName("The subtree is delivered in the key kind of the source")
    void theSubtreeInTheSourcesKeyKind() {
        Tenant root = tenant(2L, "Regional", 1L, "1");
        root.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "1001");
        Tenant kind = tenant(3L, "North", 2L, "2");
        kind.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "1002");
        logIn("clerk", Set.of("USER"), root);

        Set<String> partner = service().visibleTenantKeys(
                TenantKeyKind.property(TenantKeyProperties.PARTNER_ID)).orElseThrow();
        Set<String> payload = service().visibleTenantKeys(TenantKeyKind.DATA_ID).orElseThrow();

        assertEquals(Set.of("1001", "1002"), partner);
        assertEquals(Set.of("1", "2"), payload);
    }

    @Test
    @DisplayName("A key value held by two tenants matches for neither of them (fail closed)")
    void aSharedKeyValueMatchesNobody() {
        Tenant regional = tenant(2L, "Regional", 1L, "1");
        regional.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "1001");
        Tenant north = tenant(3L, "North", 2L, "2");
        north.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "1002");
        // Outside the clerk's subtree, but with the same number as Regional.
        Tenant other = tenant(4L, "Other", null, "3");
        other.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, " 1001 ");
        logIn("clerk", Set.of("USER"), regional);

        assertEquals(Set.of("1002"), service().visibleTenantKeys(
                TenantKeyKind.property(TenantKeyProperties.PARTNER_ID)).orElseThrow(),
                "1001 belongs to two tenants and must not open either one's rows");
        String sql = filter().apply(QUERY, propertySource(TenantKeyProperties.PARTNER_ID),
                TenantFilterService.Mode.AUTOMATIC);
        assertFalse(sql.contains("1001"), sql);
    }

    // --------------------------------------------------------------- Helpers

    private TenantContextService service() {
        return new TenantContextService(userStore(), tenantStore(), TenantKeyProperties.defined());
    }

    private DataSource propertySource(String propertyKey) {
        DataSource ds = source("tenantid");
        ds.setTenantKeyKind(TenantKeyKind.PROPERTY_NAME);
        ds.setTenantKeyProperty(propertyKey);
        return ds;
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

    /** Creates the tenant AND hangs it into the tree the repository returns. */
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

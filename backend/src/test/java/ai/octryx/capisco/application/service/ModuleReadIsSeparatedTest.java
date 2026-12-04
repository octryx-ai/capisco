package ai.octryx.capisco.application.service;

import ai.octryx.capisco.moduleapi.ModuleDataAccess;
import ai.octryx.capisco.moduleapi.ModuleDataSourceBinding;
import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.tenant.NoTenantException;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantFilterService;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.UnfilterableQueryException;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A module's read through a bound data source always goes through the tenant filter and cannot bypass it.
 * Also pins the ways that could break: no tenant column, an unexplained unfiltered read, an unplaceable condition.
 */
class ModuleReadIsSeparatedTest {

    private static final String NEED = "alpha-warehouse";

    // The same shape as the platform's own tenant fixture: an assigned tenant
    // with a child, and a sibling branch that has to stay invisible.
    private static final long ROOT = 1L;
    private static final long NORTHWIND = 10L;     // data 60, external 960 <- assigned
    private static final long RETAIL = 11L;        // data 61, external 961
    private static final long EASTWIND = 20L;      // data 50, external 950

    private final List<Tenant> tree = List.of(
            tenant(ROOT, "Group", null, "0", 900L),
            tenant(NORTHWIND, "Northwind", ROOT, "60", 960L),
            tenant(RETAIL, "Northwind Retail", NORTHWIND, "61", 961L),
            tenant(EASTWIND, "Eastwind", ROOT, "50", 950L));

    /** A module's read, written the way a module has to write it: anchored on the tenant table. */
    private static final String READ =
            "SELECT i.item_id, i.name FROM wh.item_groups g"
            + " JOIN wh.items i ON i.group_id = g.group_id"
            + " WHERE g.group_id = :id ORDER BY i.position";

    private User signedIn;

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
        signedIn = null;
    }

    // ------------------------------------------------------- the normal case

    @Test
    @DisplayName("A module's read carries the caller's tenants - in the key kind the source declares")
    void aModuleReadIsRestricted() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        String sql = tenantScoped(source("tenantid", "PROPERTY")).apply(READ);

        assertTrue(sql.contains("'960'") && sql.contains("'961'"),
                "the assigned tenant and its child: " + sql);
        assertFalse(sql.contains("'950'"), "the sibling branch must not reach the statement: " + sql);
        assertFalse(sql.contains("'900'"), "nor the parent above the assignment: " + sql);
        assertFalse(sql.contains("'60'") && !sql.contains("'960'"),
                "the data id belongs in a data-id column, not in this one: " + sql);
        assertTrue(sql.indexOf("g.tenantid") > 0,
                "the condition hangs on the top-level table's alias: " + sql);
        int where = sql.toUpperCase().indexOf("WHERE");
        assertTrue(where > 0 && where < sql.toUpperCase().indexOf("ORDER BY"),
                "a condition behind the ORDER BY is a syntax error, not a separation: " + sql);
    }

    @Test
    @DisplayName("An administrator's read comes back untouched")
    void anAdministratorIsUnrestricted() {
        signIn("chief", Set.of("ADMIN", "USER"), null);
        assertEquals(READ, tenantScoped(source("tenantid", "PROPERTY")).apply(READ));
    }

    @Test
    @DisplayName("A user with no tenant assigned reads nothing - and is told why")
    void aUserWithoutATenantReadsNothing() {
        // No tenant assigned must not read like "no user": it is refused, never run unfiltered.
        signIn("newcomer", Set.of("USER"), null);

        NoTenantException refused = assertThrows(NoTenantException.class,
                () -> tenantScoped(source("tenantid", "PROPERTY")).apply(READ));
        assertTrue(refused.getMessage().contains("newcomer"), refused.getMessage());
    }

    @Test
    @DisplayName("With nobody signed in the read returns nothing rather than everything")
    void withoutAUserTheReadIsEmptied() {
        // A module answers requests, so there is no batch case to be lenient
        // for. Mode ALWAYS turns "no user" into a condition that matches no row.
        String sql = tenantScoped(source("tenantid", "PROPERTY")).apply(READ);

        assertTrue(sql.contains("IN (NULL)"), sql);
        assertFalse(sql.equals(READ), "an unfiltered statement is exactly what must not happen: " + sql);
    }

    // ------------------------------------------------- the three quiet failures

    @Test
    @DisplayName("A statement whose condition cannot be placed is refused, not run")
    void anUnfilterableStatementIsRefused() {
        // A read hidden in a text the database runs itself leaves no place for the tenant condition, so it is refused.
        signIn("planner", Set.of("USER"), NORTHWIND);
        String readInsideText = "SELECT query_to_xml('SELECT * FROM wh.items', true, false, '')";
        assertThrows(UnfilterableQueryException.class,
                () -> tenantScoped(source("tenantid", "PROPERTY")).apply(readInsideText));
        assertThrows(UnfilterableQueryException.class,
                () -> tenantScoped(source("tenantid", "PROPERTY")).apply("SELECT 1 FROM wh.items WHERE x = 'open"));

        // a table only inside a subquery is not refused: the condition goes into the subquery
        String sql = tenantScoped(source("tenantid", "PROPERTY"))
                .apply("SELECT (SELECT count(*) FROM wh.items WHERE group_id = 7)");
        assertTrue(sql.contains("tenantid IN ('960', '961')"), sql);
    }

    @Test
    @DisplayName("A data source that names no tenant column refuses the read instead of widening it")
    void aSourceWithoutATenantColumnRefuses() {
        // The configuration gap that would otherwise disable the separation
        // silently: the platform's filter returns the statement unchanged when
        // there is no column to filter on. Refused at the door, and refused for
        // an ADMIN too - a gap that only shows for restricted users is one that
        // gets found in an installation.
        signIn("chief", Set.of("ADMIN", "USER"), null);

        IllegalStateException refused = assertThrows(IllegalStateException.class,
                () -> tenantScoped(source(null, "PROPERTY")));
        assertTrue(refused.getMessage().contains("warehouse-live"), refused.getMessage());
        assertTrue(refused.getMessage().contains(NEED), refused.getMessage());
    }

    @Test
    @DisplayName("The unfiltered door needs a stated reason")
    void theUnfilteredDoorNeedsAReason() {
        ModuleDataSourceBinding binding = binding(source("tenantid", "PROPERTY"));

        assertThrows(IllegalArgumentException.class, () -> binding.unfiltered(null));
        assertThrows(IllegalArgumentException.class, () -> binding.unfiltered("   "));
        assertThrows(IllegalArgumentException.class, () -> binding.unfiltered("master data"),
                "a word is not a reason - the point is that a reviewer can check it");
    }

    @Test
    @DisplayName("The unfiltered door really is unfiltered - for a restricted caller too")
    void theUnfilteredDoorDoesNotFilter() {
        // Otherwise the escape would be theatre: master data has no tenant, and
        // a condition on it returns an empty variable picker rather than a
        // separation.
        signIn("planner", Set.of("USER"), NORTHWIND);
        ModuleDataAccess catalogue = binding(source("tenantid", "PROPERTY"))
                .unfiltered("The operator catalogue is installation-wide and carries no tenant column.");

        assertEquals(READ, ((PlatformModuleDataAccess) catalogue).apply(READ));
    }

    @Test
    @DisplayName("The binding hands out no connection at all - the trap cannot come back by accident")
    void noConnectionEscapesTheBinding() {
        // The defect was a getter. Nobody will remove the accessors above, but
        // adding a convenience getter "just for this one case" is exactly how
        // the old shape returns - and it would be a one-line change nobody
        // reads twice.
        for (Method method : ModuleDataSourceBinding.class.getMethods()) {
            assertFalse(javax.sql.DataSource.class.isAssignableFrom(method.getReturnType()),
                    "a module must not be able to obtain a connection: " + method);
            assertFalse(java.sql.Connection.class.isAssignableFrom(method.getReturnType()),
                    "a module must not be able to obtain a connection: " + method);
        }
    }

    // ------------------------------------------------------------------ Setup

    private PlatformModuleDataAccess tenantScoped(DataSource source) {
        return PlatformModuleDataAccess.tenantScoped(NEED, source, null, filter());
    }

    private ModuleDataSourceBinding binding(DataSource source) {
        return new ModuleDataSourceBinding(NEED, source.getName(), source.getSchema(),
                new ModuleDataSourceBinding.Accessors() {
                    @Override public ModuleDataAccess tenantScoped() {
                        return PlatformModuleDataAccess.tenantScoped(NEED, source, null, filter());
                    }

                    @Override public ModuleDataAccess unfiltered(String reason) {
                        return PlatformModuleDataAccess.unfiltered(NEED, source, null, reason);
                    }
                });
    }

    private TenantFilterService filter() {
        return new TenantFilterService(context(), new SQLQueryModifier());
    }

    private TenantContextService context() {
        return new TenantContextService(userRepo(), tenantRepo(),
                ai.octryx.capisco.tenant.TenantKeyProperties.defined());
    }

    private DataSource source(String tenantColumn, String keyKind) {
        DataSource source = new DataSource();
        source.setId(1L);
        source.setName("warehouse-live");
        source.setSchema("wh");
        source.setSourceType(DataSourceType.DATABASE);
        source.setTenantColumn(tenantColumn);
        source.setTenantKeyKind(keyKind);
        if ("PROPERTY".equals(keyKind)) {
            // The column carries the number another system gives the tenant,
            // kept as the tenant property partner_id.
            source.setTenantKeyProperty(ai.octryx.capisco.tenant.TenantKeyProperties.PARTNER_ID);
        }
        return source;
    }

    private static Tenant tenant(long id, String name, Long parent, String dataId, Long external) {
        Tenant tenant = new Tenant(name, parent);
        tenant.setId(id);
        tenant.setExternalKey(dataId);
        if (external != null) {
            tenant.getPropertyValues().put(ai.octryx.capisco.tenant.TenantKeyProperties.PARTNER_ID_PROPERTY,
                    String.valueOf(external));
        }
        return tenant;
    }

    /** Signs a user in the way the application does: SecurityContext plus the stored user. */
    private void signIn(String username, Set<String> roles, Long assignedTenantId) {
        List<SimpleGrantedAuthority> authorities = roles.stream()
                .map(role -> new SimpleGrantedAuthority("ROLE_" + role))
                .toList();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "n/a", authorities));

        User user = new User();
        user.setId(1L);
        user.setUsername(username);
        user.setRoles(new HashSet<>(roles));
        user.setGroups(new HashSet<>());
        if (assignedTenantId != null) {
            user.setAssignedTenant(tree.stream()
                    .filter(t -> t.getId().equals(assignedTenantId)).findFirst().orElseThrow());
        }
        this.signedIn = user;
    }

    private UserRepository userRepo() {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class}, (proxy, method, args) ->
                        switch (method.getName()) {
                            case "findByUsername", "findWithGroupsByUsername" ->
                                    signedIn != null && signedIn.getUsername().equals(args[0])
                                            ? Optional.of(signedIn) : Optional.empty();
                            default -> fallback(method.getReturnType());
                        });
    }

    private TenantRepository tenantRepo() {
        return (TenantRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{TenantRepository.class}, (proxy, method, args) ->
                        switch (method.getName()) {
                            case "findAll" -> List.copyOf(tree);
                            case "findById" -> tree.stream()
                                    .filter(t -> t.getId().equals(args[0])).findFirst();
                            default -> fallback(method.getReturnType());
                        });
    }

    private static Object fallback(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }
}

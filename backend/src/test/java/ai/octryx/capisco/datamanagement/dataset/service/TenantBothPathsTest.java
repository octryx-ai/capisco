package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import ai.octryx.capisco.tenant.TenantFilterService;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.workflow.service.DataQueryNodeService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Field;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * One rule, two paths - and the test holds them together. The same data source can be queried in
 * two ways: through a page ({@link DatasetQueryService}) and through a workflow node ({@link
 * DataQueryNodeService}).
 */
class TenantBothPathsTest {

    private static final String COLUMN = "TENANT_ID";
    private static final String QUERY =
            "SELECT TICKET_ID FROM TICKETS ORDER BY CREATED_AT DESC";

    /** The statement of the workflow path that went to the database last. */
    private final List<String> executed = new ArrayList<>();

    private User signedIn;

    @AfterEach
    void clearingTheContext() {
        SecurityContextHolder.clearContext();
        executed.clear();
    }

    @Test
    @DisplayName("Both paths append the same condition to the same source")
    void bothPathsFilterIdentically() {
        logIn("clerk", Set.of("USER"), tenant(7, "Neighbour Co", 1L, "7"));

        String viaThePage = pageService().tenantFilter(QUERY, dataset(source(COLUMN)));
        String viaTheWorkflow = workflowSql(source(COLUMN), Map.of());

        assertTrue(viaThePage.contains("TENANT_ID IN ('7')"), viaThePage);
        assertEquals(viaThePage, viaTheWorkflow,
                "the page path and the workflow path have to produce the same condition");
    }

    @Test
    @DisplayName("The workflow path filters INTERNAL sources too - that is where the data hangs")
    void workflowFiltersInternalSource() {
        logIn("clerk", Set.of("USER"), tenant(7, "Neighbour Co", 1L, "7"));

        DataSource intern = source(COLUMN);
        assertEquals(DataSourceType.DATABASE, intern.getSourceType(), "both are internal sources");

        assertTrue(workflowSql(intern, Map.of()).contains("TENANT_ID IN ('7')"));
    }

    @Test
    @DisplayName("The workflow path keeps filtering external sources")
    void workflowFiltersExternalSource() {
        logIn("clerk", Set.of("USER"), tenant(7, "Neighbour Co", 1L, "7"));

        DataSource extern = source(COLUMN);
        extern.setSourceType(DataSourceType.EXTERNAL_DATABASE);
        extern.setConnectionMode("DIRECT");

        assertTrue(workflowSql(extern, Map.of()).contains("TENANT_ID IN ('7')"));
    }

    @Test
    @DisplayName("Without a logged-in user the batch keeps running unfiltered")
    void aBatchRunStaysUnfiltered() {
        // No SecurityContext: schedule, queue, batch run.
        assertEquals(QUERY, workflowSql(source(COLUMN), Map.of()),
                "a run without a user has no tenant - it processes all of them");
        assertEquals(QUERY, pageService().tenantFilter(QUERY, dataset(source(COLUMN))));
    }

    @Test
    @DisplayName("A system run is unfiltered even with a logged-in user")
    void aSystemRunStaysUnfiltered() {
        logIn("clerk", Set.of("USER"), tenant(7, "Neighbour Co", 1L, "7"));

        // The engine puts "OFF" into the context for execution kind SYSTEM.
        assertEquals(QUERY, workflowSql(source(COLUMN), Map.of("_context", Map.of("tenantFilter", "OFF"))));
    }

    @Test
    @DisplayName("A tenantFilter sent in the request input cannot switch the filter off")
    void theInputCannotSwitchTheFilterOff() {
        logIn("clerk", Set.of("USER"), tenant(7, "Neighbour Co", 1L, "7"));

        // The run's variables start as a copy of the request: a top-level "tenantFilter" is user input.
        String sql = workflowSql(source(COLUMN), Map.of("tenantFilter", "OFF",
                "_context", Map.of("tenantFilter", "AUTOMATIC")));
        assertTrue(sql.contains("TENANT_ID IN ('7')"), sql);
        // Without any context (a node outside a run) the input does not count either.
        executed.clear();
        assertTrue(workflowSql(source(COLUMN), Map.of("tenantFilter", "OFF")).contains("IN ('7')"));
    }

    @Test
    @DisplayName("A node's own tenantFilter may tighten the flow's mode, never loosen it")
    void theNodeMayOnlyTighten() {
        assertEquals(TenantFilterService.Mode.ALWAYS, TenantFilterService.modeFor(
                Map.of("tenantFilter", "ALWAYS"), Map.of("_context", Map.of("tenantFilter", "AUTOMATIC"))));
        assertEquals(TenantFilterService.Mode.AUTOMATIC, TenantFilterService.modeFor(
                Map.of("tenantFilter", "OFF"), Map.of("_context", Map.of("tenantFilter", "AUTOMATIC"))));
        assertEquals(TenantFilterService.Mode.OFF, TenantFilterService.modeFor(
                Map.of(), Map.of("_context", Map.of("tenantFilter", "OFF"))));
    }

    @Test
    @DisplayName("Mode ALWAYS returns nothing instead of everything when there is no user")
    void modeAlwaysWithoutAUser() {
        String sql = workflowSql(source(COLUMN), Map.of("_context", Map.of("tenantFilter", "ALWAYS")));

        assertTrue(sql.contains("IN (NULL)"), sql);
        assertFalse(sql.equals(QUERY), "unfiltered would be wrong here");
    }

    @Test
    @DisplayName("A source without a tenant column is refused to a restricted user on both paths - fail closed")
    void anUndeclaredSourceIsRefused() {
        logIn("clerk", Set.of("USER"), tenant(7, "Neighbour Co", 1L, "7"));

        DataQueryNodeService node = new DataQueryNodeService();
        setField(node, "dataSourceRepository", repository(source(null)));
        setField(node, "tenantFilter", filterService());
        setField(node, "databaseMetadataService", metadataService());
        setField(node, "directQueryService", directService());
        Map<String, Object> result = node.execute(new HashMap<>(Map.of("dataSourceId", 1, "query", QUERY)),
                new HashMap<>());
        assertEquals(false, result.get("success"), "an undeclared source must not be read: " + result);
        assertTrue(executed.isEmpty(), "nothing may reach the database");
        assertThrows(ai.octryx.capisco.tenant.UnfilterableQueryException.class,
                () -> pageService().tenantFilter(QUERY, dataset(source(null))));
    }

    @Test
    @DisplayName("A source declared tenant-free stays unchanged; an ADMIN reads an undeclared one unchanged")
    void declaredOrAdminStaysUnchanged() {
        logIn("clerk", Set.of("USER"), tenant(7, "Neighbour Co", 1L, "7"));
        DataSource free = source(null);
        free.setTenantKeyKind(TenantFilterService.TENANT_FREE);
        assertEquals(QUERY, workflowSql(free, Map.of()));
        assertEquals(QUERY, pageService().tenantFilter(QUERY, dataset(free)));

        executed.clear();
        logIn("operator", Set.of("ADMIN"), null);
        assertEquals(QUERY, workflowSql(source(null), Map.of()));
        assertEquals(QUERY, pageService().tenantFilter(QUERY, dataset(source(null))));
    }

    // ---------------------------------------------------- The workflow path

    /**
     * Runs the data node and returns the statement that actually went to the
     * database. What is checked is therefore the production path, not a rebuilt
     * copy of it.
     */
    private String workflowSql(DataSource source, Map<String, Object> variables) {
        DataQueryNodeService node = new DataQueryNodeService();
        setField(node, "dataSourceRepository", repository(source));
        setField(node, "tenantFilter", filterService());
        setField(node, "databaseMetadataService", metadataService());
        setField(node, "directQueryService", directService());

        Map<String, Object> configuration = new HashMap<>();
        configuration.put("dataSourceId", 1);
        configuration.put("query", QUERY);

        Map<String, Object> result = node.execute(configuration, new HashMap<>(variables));
        assertEquals(true, result.get("success"), "the execution failed: " + result.get("error"));
        assertEquals(1, executed.size(), "exactly one statement expected");
        return executed.get(0);
    }

    /** Internal sources run through this service. */
    private DatabaseMetadataService metadataService() {
        return new DatabaseMetadataService(null, null, null, null, null) {
            @Override
            public Map<String, Object> executeQuery(Long id, String sql, String password, int maxRows,
                                                    Object[] parameter) {
                executed.add(sql);
                return new HashMap<>(Map.of("success", true, "data", List.of()));
            }

            @Override
            public Map<String, Object> readQuery(Long id, String sql, int maxRows, Object[] parameter) {
                executed.add(sql);
                return new HashMap<>(Map.of("success", true, "data", List.of()));
            }
        };
    }

    /** External sources with a direct connection run through this one. */
    private DirectQueryService directService() {
        return new DirectQueryService(null, null) {
            @Override
            public List<Map<String, Object>> read(DataSource ds, String sql, Object... parameter) {
                executed.add(sql);
                return List.of();
            }

            @Override
            public List<Map<String, Object>> query(DataSource ds, String sql) {
                executed.add(sql);
                return List.of();
            }

            @Override
            public List<Map<String, Object>> query(DataSource ds, String sql, Object... parameter) {
                executed.add(sql);
                return List.of();
            }
        };
    }

    private static void setField(Object target, String name, Object value) {
        try {
            Field field = target.getClass().getDeclaredField(name);
            field.setAccessible(true);
            field.set(target, value);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("Field '" + name + "' no longer exists", e);
        }
    }

    // -------------------------------------------------------- The page path

    private DatasetQueryService pageService() {
        return new DatasetQueryService(null, null, null,
                new UserContextService(userStore()),
                new SQLQueryModifier(), filterService(), null, null, null, null);
    }

    private Dataset dataset(DataSource source) {
        Dataset ds = new Dataset();
        ds.setDataSource(source);
        return ds;
    }

    // --------------------------------------------------------------- Helpers

    private TenantFilterService filterService() {
        return new TenantFilterService(
                new TenantContextService(userStore(), tenantStore()), new SQLQueryModifier());
    }

    private DataSource source(String tenantColumn) {
        DataSource ds = new DataSource();
        ds.setId(1L);
        ds.setName("demo-db");
        ds.setSourceType(DataSourceType.DATABASE);
        ds.setTenantColumn(tenantColumn);
        return ds;
    }

    private DataSourceRepository repository(DataSource source) {
        return (DataSourceRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{DataSourceRepository.class},
                (p, m, a) -> "findById".equals(m.getName())
                        ? Optional.of(source)
                        : standard(m.getReturnType()));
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
                        ? List.of(tenant(1, "Root", null, "0"),
                                  tenant(7, "Neighbour Co", 1L, "7"))
                        : standard(m.getReturnType()));
    }

    private static Tenant tenant(long id, String name, Long parent, String dataId) {
        Tenant t = new Tenant(name, parent);
        t.setId(id);
        t.setExternalKey(dataId);
        return t;
    }

    private void logIn(String name, Set<String> roles, Tenant tenant) {
        List<SimpleGrantedAuthority> permissions = roles.stream()
                .map(r -> new SimpleGrantedAuthority("ROLE_" + r))
                .toList();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(name, "n/a", permissions));

        User u = new User();
        u.setUsername(name);
        u.setRoles(new HashSet<>(roles));
        u.setGroups(new HashSet<>());
        u.setAssignedTenant(tenant);
        this.signedIn = u;
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}

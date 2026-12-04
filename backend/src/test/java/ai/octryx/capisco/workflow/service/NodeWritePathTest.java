package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.datamanagement.dataset.service.DatabaseMetadataService;
import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.tenant.TenantFilterService;
import ai.octryx.capisco.tenant.TenantWriteGuard;
import ai.octryx.capisco.tenant.TenantBindingResolver;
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

import java.lang.reflect.Field;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The tenant boundary on the real data node's write path ({@code mode=write}), as an action button triggers it.
 * Tenants, table and statement are invented.
 */
class NodeWritePathTest {

    private static final String OWN = "1042";
    private static final String FOREIGN = "9999";
    private static final String COLUMN = "tenant_no";

    /** What actually went to the database. */
    private final List<String> executed = new ArrayList<>();

    private User signedIn;

    @AfterEach
    void purge() {
        SecurityContextHolder.clearContext();
        executed.clear();
        signedIn = null;
    }

    @Test
    @DisplayName("Writing with a foreign tenant aborts the run")
    void aForeignTenantIsRejected() {
        logIn("clerk", Set.of("USER"), tenant(70L, "Haus Nord", OWN));

        Map<String, Object> result = write(FOREIGN, Map.of());

        assertEquals(false, result.get("success"), "the node should have stopped");
        assertTrue(String.valueOf(result.get("error")).contains(FOREIGN), String.valueOf(result.get("error")));
        assertTrue(executed.isEmpty(), "nothing may have reached the database: " + executed);
    }

    @Test
    @DisplayName("Writing with your own tenant goes through")
    void yourOwnTenantPassesThrough() {
        logIn("clerk", Set.of("USER"), tenant(70L, "Haus Nord", OWN));

        Map<String, Object> result = write(OWN, Map.of());

        assertEquals(true, result.get("success"), "error: " + result.get("error"));
        assertEquals(1, executed.size());
    }

    @Test
    @DisplayName("A run without a logged-in user keeps writing - the batch must not die")
    void aBatchRunKeepsWriting() {
        // No SecurityContext: schedule, queue, system run.
        Map<String, Object> result = write(FOREIGN, Map.of());

        assertEquals(true, result.get("success"), "error: " + result.get("error"));
        assertEquals(1, executed.size());
    }

    @Test
    @DisplayName("The target tenant comes from the session, not from the input")
    void theTargetTenantComesFromTheSession() {
        logIn("clerk", Set.of("USER"), tenant(70L, "Haus Nord", OWN));

        // The request input tries to slip a foreign tenant in under the reserved name.
        Map<String, Object> contextVars = new HashMap<>();
        contextVars.put("session", Map.of("tenant", OWN));
        Map<String, Object> variables = new HashMap<>();
        variables.put("_context", contextVars);
        variables.put("session", Map.of("tenant", FOREIGN));

        Map<String, Object> result = write("${session.tenant}", variables);

        assertEquals(true, result.get("success"), "error: " + result.get("error"));
        assertEquals(1, executed.size());
    }

    @Test
    @DisplayName("The flow kind arrives at the node - a system run writes for all tenants")
    void executionKindReachesTheNode() {
        logIn("clerk", Set.of("USER"), tenant(70L, "Haus Nord", OWN));

        // The engine passes the execution kind as "tenantFilter" in _context.
        Map<String, Object> variables = new HashMap<>();
        variables.put("_context", Map.of("tenantFilter", "OFF"));

        Map<String, Object> result = write(FOREIGN, variables);

        assertEquals(true, result.get("success"), "error: " + result.get("error"));
        assertEquals(1, executed.size());
    }

    @Test
    @DisplayName("An UPDATE gets the tenant condition - as mode=read with RETURNING too")
    void updateWithReturningIsRestricted() {
        logIn("clerk", Set.of("USER"), tenant(70L, "Haus Nord", OWN));

        Map<String, Object> configuration = new LinkedHashMap<>();
        configuration.put("dataSourceId", 1);
        configuration.put("mode", "read");     // the setting says "reading" ...
        configuration.put("query", "UPDATE operation SET amount = 1 WHERE id = 2 RETURNING amount");

        Map<String, Object> result = node().execute(configuration, new HashMap<>());

        assertEquals(true, result.get("success"), "error: " + result.get("error"));
        String statement = executed.get(0);
        assertTrue(statement.contains("operation." + COLUMN + " IN ('" + OWN + "')"), statement);
        assertTrue(statement.indexOf(COLUMN + " IN") < statement.indexOf("RETURNING"),
                "the condition belongs BEFORE the RETURNING: " + statement);
    }

    @Test
    @DisplayName("A statement against a table without a tenant column keeps running")
    void aTableWithoutATenantColumnKeepsRunning() {
        logIn("clerk", Set.of("USER"), tenant(70L, "Haus Nord", OWN));

        Map<String, Object> configuration = new LinkedHashMap<>();
        configuration.put("dataSourceId", 1);
        configuration.put("mode", "read");
        configuration.put("query", "UPDATE counter SET value = value + 1 WHERE name = 'x'"
                + " RETURNING value - 1 AS taken");

        Map<String, Object> result = node().execute(configuration, new HashMap<>());

        assertEquals(true, result.get("success"), "error: " + result.get("error"));
        assertFalse(executed.get(0).contains(COLUMN),
                "a condition on a column that does not exist there is a stop"
                        + " and not a separation: " + executed.get(0));
    }

    @Test
    @DisplayName("A dry-run discarded UPDATE gets the tenant condition too")
    void aDiscardedUpdateIsRestricted() {
        logIn("clerk", Set.of("USER"), tenant(70L, "Haus Nord", OWN));

        Map<String, Object> configuration = new LinkedHashMap<>();
        configuration.put("dataSourceId", 1);
        configuration.put("mode", "read");
        configuration.put("_dryRunDiscard", true);
        configuration.put("query", "UPDATE operation SET amount = 1 WHERE id = 2 RETURNING amount");

        Map<String, Object> result = node().execute(configuration, new HashMap<>());

        assertEquals(true, result.get("success"), "error: " + result.get("error"));
        assertEquals(true, result.get("simulated"));
        assertTrue(executed.get(0).contains("operation." + COLUMN + " IN ('" + OWN + "')"), executed.get(0));
    }

    @Test
    @DisplayName("A dry-run discarded INSERT for a foreign tenant is refused before the database")
    void aDiscardedForeignInsertIsRefused() {
        logIn("clerk", Set.of("USER"), tenant(70L, "Haus Nord", OWN));

        Map<String, Object> configuration = new LinkedHashMap<>();
        configuration.put("dataSourceId", 1);
        configuration.put("mode", "read");
        configuration.put("_dryRunDiscard", true);
        configuration.put("query", "INSERT INTO operation (id, " + COLUMN + ", amount) VALUES (?, ?, ?)");
        configuration.put("parameters", List.of("1", FOREIGN, "100"));

        Map<String, Object> result = node().execute(configuration, new HashMap<>());

        assertEquals(false, result.get("success"), "the node should have stopped");
        assertTrue(executed.isEmpty(), "nothing may have reached the database: " + executed);
    }

    // ---------------------------------------------------------------- Helpers

    /** Runs a writing node that sets the tenant as a parameter. */
    private Map<String, Object> write(Object tenantValue, Map<String, Object> variables) {
        Map<String, Object> configuration = new LinkedHashMap<>();
        configuration.put("dataSourceId", 1);
        configuration.put("mode", "write");
        configuration.put("query",
                "INSERT INTO operation (id, " + COLUMN + ", amount) VALUES (?, ?, ?)");
        configuration.put("parameters", List.of("1", tenantValue, "100"));
        return node().execute(configuration, new HashMap<>(variables));
    }

    private DataQueryNodeService node() {
        DataQueryNodeService node = new DataQueryNodeService();
        setField(node, "dataSourceRepository", repository());
        setField(node, "tenantFilter", new TenantFilterService(
                tenantContext(), new SQLQueryModifier(), tableCatalogue()));
        setField(node, "writeGuard", new TenantWriteGuard(
                tenantContext(), new SQLQueryModifier(), tableCatalogue()));
        setField(node, "databaseMetadataService", metadataService());
        setField(node, "directQueryService", directService());
        return node;
    }

    /** "counter" carries no tenant - like a sequence table. */
    private TenantBindingResolver tableCatalogue() {
        return new TenantBindingResolver(null) {
            @Override
            public Boolean hasColumn(DataSource source, String table, String column) {
                return !"counter".equalsIgnoreCase(table);
            }
        };
    }

    private DirectQueryService directService() {
        return new DirectQueryService(null, null) {
            @Override
            public int update(DataSource ds, String sql, Object... parameter) {
                executed.add(sql);
                return 1;
            }

            @Override
            public int update(DataSource ds, String sql) {
                executed.add(sql);
                return 1;
            }

            @Override
            public List<Map<String, Object>> queryAndDiscard(DataSource ds, String sql, Object... parameter) {
                executed.add(sql);
                return List.of();
            }
        };
    }

    private DatabaseMetadataService metadataService() {
        return new DatabaseMetadataService(null, null, null, null, null) {
            @Override
            public Map<String, Object> readQuery(Long id, String sql, int maxRows, Object[] parameter) {
                executed.add(sql);
                return new HashMap<>(Map.of("success", true, "data", List.of()));
            }

            @Override
            public Map<String, Object> executeQuery(Long id, String sql, String password, int maxRows,
                                                    Object[] parameter) {
                executed.add(sql);
                return new HashMap<>(Map.of("success", true, "data", List.of()));
            }
        };
    }

    private TenantContextService tenantContext() {
        return new TenantContextService(userStore(), tenantStore());
    }

    private DataSourceRepository repository() {
        DataSource ds = new DataSource();
        ds.setId(1L);
        ds.setName("business-data");
        ds.setSourceType(DataSourceType.DATABASE);
        ds.setTenantColumn(COLUMN);
        return (DataSourceRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{DataSourceRepository.class},
                (p, m, a) -> "findById".equals(m.getName())
                        ? Optional.of(ds) : standard(m.getReturnType()));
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
                        ? List.of(tenant(70L, "Haus Nord", OWN),
                                  tenant(71L, "Haus Sued", FOREIGN))
                        : standard(m.getReturnType()));
    }

    private static Tenant tenant(long id, String name, String dataId) {
        Tenant t = new Tenant(name, null);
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
        u.setGroups(new HashSet<Group>());
        u.setAssignedTenant(tenant);
        this.signedIn = u;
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

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}

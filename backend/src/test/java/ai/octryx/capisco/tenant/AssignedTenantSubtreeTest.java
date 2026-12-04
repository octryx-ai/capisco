package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.DatabaseMetadataService;
import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.workflow.service.DataQueryNodeService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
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
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A user assigned to a tenant sees that tenant's subtree - and nothing else. What this pins down. */
class AssignedTenantSubtreeTest {

    // The tree. "Northwind" is assigned; below it two children and one
    // grandchild, beside it a sibling that has to stay invisible.
    private static final long ROOT = 1L;          // data 0,  external 900
    private static final long NORTHWIND = 10L;    // data 60, external 960  <- assigned
    private static final long RETAIL = 11L;       // data 61, external 961
    private static final long DIRECT = 12L;       // data 62, external 962
    private static final long RETAIL_EAST = 13L;  // data 63, external 963  (grandchild)
    private static final long EASTWIND = 20L;     // data 50, external 950  (sibling)
    private static final long WITHOUT_DATA_ID = 14L;

    private static final String COLUMN = "tenant_ref";
    private static final String QUERY = "SELECT id, amount FROM invoices ORDER BY issued_at DESC";

    private final List<Tenant> tree = List.of(
            tenant(ROOT, "Group", null, "0", 900L),
            tenant(NORTHWIND, "Northwind", ROOT, "60", 960L),
            tenant(RETAIL, "Northwind Retail", NORTHWIND, "61", 961L),
            tenant(DIRECT, "Northwind Direct", NORTHWIND, "62", 962L),
            tenant(RETAIL_EAST, "Northwind Retail East", RETAIL, "63", 963L),
            tenant(WITHOUT_DATA_ID, "Northwind Projects", NORTHWIND, null, null),
            tenant(EASTWIND, "Eastwind", ROOT, "50", 950L));

    /** The statements the workflow path sent to the database. */
    private final List<String> issued = new ArrayList<>();

    private User signedIn;

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
        issued.clear();
    }

    // ------------------------------------------------------ The visible scope

    @Test
    @DisplayName("The assigned tenant and every descendant are visible - the parent and the sibling are not")
    void theSubtreeIsWhatIsVisible() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        Set<Long> visible = context().visibleTenants().orElseThrow(
                () -> new AssertionError("a user with an assignment has to be restricted"))
                .stream().map(Tenant::getId).collect(Collectors.toSet());

        assertEquals(Set.of(NORTHWIND, RETAIL, DIRECT, RETAIL_EAST, WITHOUT_DATA_ID), visible,
                "the assigned tenant, its children AND the grandchild - and nothing beside them");
        assertFalse(visible.contains(ROOT), "the parent is above the assignment, not below it");
        assertFalse(visible.contains(EASTWIND), "a sibling branch is never part of the subtree");
    }

    @Test
    @DisplayName("The state reported to the UI is the same decision: SUBTREE")
    void theReportedStateMatches() {
        signIn("planner", Set.of("USER"), NORTHWIND);
        assertEquals(TenantContextService.DataAccess.SUBTREE, context().dataAccess());
    }

    @Test
    @DisplayName("The subtree is delivered in the key kind the data source asks for")
    void theKeysComeInBothKinds() {
        signIn("planner", Set.of("USER"), NORTHWIND);
        TenantContextService context = context();

        assertEquals(Set.of("60", "61", "62", "63"),
                context.visibleTenantKeys(TenantKeyKind.DATA_ID).orElseThrow(),
                "the data ids of the subtree");
        assertEquals(Set.of("960", "961", "962", "963"),
                context.visibleTenantKeys(TenantKeyKind.property(TenantKeyProperties.PARTNER_ID)).orElseThrow(),
                "the same tenants, in the value of the key property");
    }

    @Test
    @DisplayName("A tenant of the subtree without a stored key contributes nothing - it does not open the scope")
    void aTenantWithoutAKeyContributesNothing() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        Set<String> keys = context().visibleTenantKeys(TenantKeyKind.DATA_ID).orElseThrow();
        assertFalse(keys.contains(""), "an empty key would match nothing and belongs out");
        assertFalse(keys.contains("null"), keys.toString());
        assertEquals(4, keys.size(), "five tenants, four of them with a key");
    }

    // ------------------------------------------------------- The page query

    @Test
    @DisplayName("A page query carries the subtree as a condition - in the WHERE, before the ORDER BY")
    void thePageQueryCarriesTheCondition() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        String sql = filter().apply(QUERY, source(COLUMN, "DATA_ID"),
                TenantFilterService.Mode.AUTOMATIC);

        assertTrue(sql.contains("'60'") && sql.contains("'61'")
                        && sql.contains("'62'") && sql.contains("'63'"), sql);
        assertFalse(sql.contains("'50'"), "the sibling's key must never reach the statement: " + sql);
        assertFalse(sql.contains("'0'"), "nor the parent's: " + sql);

        int where = sql.toUpperCase().indexOf("WHERE");
        int orderBy = sql.toUpperCase().indexOf("ORDER BY");
        assertTrue(where > 0, "the condition needs a WHERE: " + sql);
        assertTrue(where < orderBy,
                "a condition after the ORDER BY is not a condition but a syntax error: " + sql);
    }

    @Test
    @DisplayName("The key kind of the data source decides which numbers are inserted")
    void theKeyKindOfTheSourceDecides() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        DataSource propertySource = source(COLUMN, TenantKeyKind.PROPERTY_NAME);
        propertySource.setTenantKeyProperty(TenantKeyProperties.PARTNER_ID);
        String external = filter().apply(QUERY, propertySource,
                TenantFilterService.Mode.AUTOMATIC);

        assertTrue(external.contains("'960'"), external);
        assertFalse(external.contains("'60'") && !external.contains("'960'"), external);
        // The two ranges overlap in this fixture only by prefix, never by value:
        // inserting the wrong kind would silently select somebody else's rows.
        assertFalse(external.contains("'61'"), "data ids have no business in a external-key column: " + external);
    }

    @Test
    @DisplayName("An ADMIN gets the same query back unchanged")
    void anAdminIsNotRestricted() {
        signIn("chief", Set.of("ADMIN", "USER"), null);
        TenantContextService context = context();

        assertTrue(context.visibleTenants().isEmpty(), "an empty Optional means: no restriction");
        assertEquals(TenantContextService.DataAccess.ALL, context.dataAccess());
        assertEquals(QUERY, filter().apply(QUERY, source(COLUMN, "DATA_ID"),
                        TenantFilterService.Mode.AUTOMATIC),
                "the statement of an ADMIN stays untouched");
    }

    // --------------------------------------------------------- The workflow

    @Test
    @DisplayName("A data node under the same user is restricted identically")
    void theWorkflowPathIsRestrictedTheSameWay() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        String viaThePage = filter().apply(QUERY, source(COLUMN, "DATA_ID"),
                TenantFilterService.Mode.AUTOMATIC);
        String viaTheNode = workflowSql(source(COLUMN, "DATA_ID"));

        assertEquals(viaThePage, viaTheNode,
                "one rule, two paths - a node that restricts differently is a hole");
        assertTrue(viaTheNode.contains("'63'"), "the grandchild belongs in it too: " + viaTheNode);
        assertFalse(viaTheNode.contains("'50'"), viaTheNode);
    }

    @Test
    @DisplayName("The same node under an ADMIN sends the query unchanged")
    void theWorkflowPathLeavesAnAdminAlone() {
        signIn("chief", Set.of("ADMIN", "USER"), null);
        assertEquals(QUERY, workflowSql(source(COLUMN, "DATA_ID")));
    }

    // ------------------------------------------------- Assignment as the gate

    @Test
    @DisplayName("Without an assignment nothing is visible - and it says so instead of showing everything")
    void withoutAnAssignmentNothingIsVisible() {
        signIn("stray", Set.of("USER"), null);
        TenantContextService context = context();

        assertThrows(NoTenantException.class, context::visibleTenants,
                "the safe direction is refusing, not falling through to every tenant");
        assertEquals(TenantContextService.DataAccess.NO_TENANT_ASSIGNED, context.dataAccess());
    }

    @Test
    @DisplayName("A tenant asked for from the client is only accepted when it is the user's own")
    void aRequestedTenantIsCheckedAgainstTheSession() {
        signIn("planner", Set.of("USER"), NORTHWIND);
        TenantContextService context = context();

        assertEquals(NORTHWIND, context.resolveTenantId(null), "without a parameter: their own");
        assertEquals(NORTHWIND, context.resolveTenantId(NORTHWIND), "a matching parameter confirms");
        assertThrows(AccessDeniedException.class, () -> context.resolveTenantId(EASTWIND),
                "a foreign tenant is refused, not silently replaced");
    }

    @Test
    @DisplayName("The list behind the tenant picker is the subtree, not the whole table")
    void thePickerOffersTheSubtreeOnly() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        // /api/tenants/visible maps straight from visibleTenants(); an empty Optional there means
        // "all tenants".
        Set<Tenant> offered = context().visibleTenants().orElseThrow();
        assertEquals(5, offered.size(), offered.toString());
        assertTrue(offered.size() < tree.size(), "a picker showing the whole table would be the bug");
    }

    // ------------------------------------------------------------- Machinery

    /** Runs the real data node and returns the statement it issued. */
    private String workflowSql(DataSource source) {
        DataQueryNodeService node = new DataQueryNodeService();
        set(node, "dataSourceRepository", dataSourceRepo(source));
        set(node, "tenantFilter", filter());
        set(node, "databaseMetadataService", metadata());
        set(node, "directQueryService", direct());

        Map<String, Object> configuration = new HashMap<>();
        configuration.put("dataSourceId", 1);
        configuration.put("query", QUERY);

        Map<String, Object> result = node.execute(configuration, new HashMap<>());
        assertEquals(true, result.get("success"), "the node failed: " + result.get("error"));
        assertEquals(1, issued.size(), "exactly one statement expected");
        return issued.get(0);
    }

    private DatabaseMetadataService metadata() {
        return new DatabaseMetadataService(null, null, null, null, null) {
            @Override
            public Map<String, Object> executeQuery(Long id, String sql, String password, int maxRows,
                                                    Object[] parameters) {
                issued.add(sql);
                return new HashMap<>(Map.of("success", true, "data", List.of()));
            }

            @Override
            public Map<String, Object> readQuery(Long id, String sql, int maxRows, Object[] parameter) {
                issued.add(sql);
                return new HashMap<>(Map.of("success", true, "data", List.of()));
            }
        };
    }

    private DirectQueryService direct() {
        return new DirectQueryService(null, null) {
            @Override
            public List<Map<String, Object>> read(DataSource source, String sql, Object... parameter) {
                issued.add(sql);
                return List.of();
            }

            @Override
            public List<Map<String, Object>> query(DataSource source, String sql) {
                issued.add(sql);
                return List.of();
            }

            @Override
            public List<Map<String, Object>> query(DataSource source, String sql, Object... parameters) {
                issued.add(sql);
                return List.of();
            }
        };
    }

    private static void set(Object target, String name, Object value) {
        try {
            Field field = target.getClass().getDeclaredField(name);
            field.setAccessible(true);
            field.set(target, value);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("Field '" + name + "' no longer exists", e);
        }
    }

    private TenantFilterService filter() {
        return new TenantFilterService(context(), new SQLQueryModifier());
    }

    private TenantContextService context() {
        return new TenantContextService(userRepo(), tenantRepo(), TenantKeyProperties.defined());
    }

    private DataSource source(String tenantColumn, String keyKind) {
        DataSource source = new DataSource();
        source.setId(1L);
        source.setName("invoices");
        source.setSourceType(DataSourceType.DATABASE);
        source.setTenantColumn(tenantColumn);
        source.setTenantKeyKind(keyKind);
        return source;
    }

    private static Tenant tenant(long id, String name, Long parent, String dataId, Long external) {
        Tenant tenant = new Tenant(name, parent);
        tenant.setId(id);
        tenant.setExternalKey(dataId);
        if (external != null) {
            tenant.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, String.valueOf(external));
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

    private DataSourceRepository dataSourceRepo(DataSource source) {
        return (DataSourceRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{DataSourceRepository.class}, (proxy, method, args) ->
                        "findById".equals(method.getName())
                                ? Optional.of(source) : fallback(method.getReturnType()));
    }

    private static Object fallback(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }

    /** Guard: a fixture that stopped being a tree would make every check above meaningless. */
    @Test
    @DisplayName("The fixture really is a tree with depth and a sibling")
    void theFixtureIsWhatTheChecksAssume() {
        assertEquals(7, tree.size());
        assertNotNull(tree.stream().filter(t -> t.getId() == RETAIL_EAST).findFirst().orElseThrow()
                .getParentId(), "the grandchild needs a parent for the walk to have depth");
        assertEquals(RETAIL, tree.stream().filter(t -> t.getId() == RETAIL_EAST)
                .findFirst().orElseThrow().getParentId());
    }
}

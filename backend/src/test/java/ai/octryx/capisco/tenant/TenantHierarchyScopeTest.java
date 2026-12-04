package ai.octryx.capisco.tenant;

import ai.octryx.capisco.appbuilder.query.SqlTemplateFiller;
import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The rule: a user sees the tenants they are assigned to and everything below them - never a tenant
 * above or beside.
 */
class TenantHierarchyScopeTest {

    private static final long ROOT = 69L, WEST = 68L, EAST = 60L, WEST_SUB = 900L;

    private final List<Tenant> tree = List.of(
            tenant(ROOT, "Root", null, "0"),
            tenant(WEST, "Tenant A", ROOT, "1001"),
            tenant(EAST, "Tenant B", ROOT, "1002"),
            tenant(WEST_SUB, "Tenant A Sub", WEST, "1011"));

    private User signedIn;

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
        signedIn = null;
    }

    // ------------------------------------------------------------ visible set

    @Test
    @DisplayName("Parent sees itself and its child; the child never sees its parent; siblings never see each other")
    void parentChildSibling() {
        signIn("west.analyst", Set.of("USER"), WEST);
        assertEquals(Set.of(WEST, WEST_SUB), visibleIds());

        signIn("west_sub.analyst", Set.of("USER"), WEST_SUB);
        assertEquals(Set.of(WEST_SUB), visibleIds(), "WEST_SUB must not see WEST above it");

        signIn("east.analyst", Set.of("USER"), EAST);
        assertEquals(Set.of(EAST), visibleIds(), "EAST must see neither WEST nor WEST_SUB beside it");
    }

    @Test
    @DisplayName("A user on the root sees everything below the root; an ADMIN is unrestricted")
    void rootAndAdmin() {
        signIn("root.user", Set.of("USER"), ROOT);
        assertEquals(Set.of(ROOT, WEST, EAST, WEST_SUB), visibleIds());

        signIn("jdoe", Set.of("ADMIN"), null);
        assertTrue(context().visibleTenants().isEmpty(), "ADMIN = no restriction");
    }

    @Test
    @DisplayName("Several assignments (direct + groups) are the union of their subtrees - deterministic own tenant")
    void multipleAssignments() {
        signIn("two.tenants", Set.of("USER"), null, group(1L, EAST), group(2L, WEST_SUB));
        assertEquals(Set.of(EAST, WEST_SUB), visibleIds());
        assertEquals(EAST, context().getCurrentTenantId(), "own = lowest group tenant id, not set order");

        signIn("direct.and.group", Set.of("USER"), WEST_SUB, group(3L, EAST));
        assertEquals(Set.of(WEST_SUB, EAST), visibleIds());
        assertEquals(WEST_SUB, context().getCurrentTenantId(), "own = the direct assignment");

        // the same rule for a STORED user (assignee checks), not only for the session
        assertEquals(Set.of(WEST_SUB, EAST), context().scopeOf(signedIn).tenantIds());
    }

    @Test
    @DisplayName("A user without any assignment sees nothing - not everything")
    void noAssignment() {
        signIn("nobody", Set.of("USER"), null);
        assertThrows(NoTenantException.class, () -> context().visibleTenants());
        assertTrue(context().scopeOf(signedIn).tenantIds().isEmpty());
        assertFalse(context().scopeOf(signedIn).unrestricted());
    }

    @Test
    @DisplayName("A requested tenant id is accepted inside the subtree only (lists, matching)")
    void resolveTenantId() {
        signIn("west.analyst", Set.of("USER"), WEST);
        assertEquals(WEST_SUB, context().resolveTenantId(WEST_SUB), "a parent may address its sub-tenant");
        assertEquals(WEST, context().resolveTenantId(null));
        assertThrows(AccessDeniedException.class, () -> context().resolveTenantId(EAST));

        signIn("west_sub.analyst", Set.of("USER"), WEST_SUB);
        assertThrows(AccessDeniedException.class, () -> context().resolveTenantId(WEST));
        assertThrows(AccessDeniedException.class, () -> context().resolveTenantIdText("1001"));
    }

    // -------------------------------------------------------- dropdown options

    @Test
    @DisplayName("The tenant dropdown (/api/tenants/visible) offers exactly the visible tenants")
    void dropdownOptions() {
        signIn("west_sub.analyst", Set.of("USER"), WEST_SUB);
        assertEquals(List.of("1011"), optionKeys());

        signIn("west.analyst", Set.of("USER"), WEST);
        assertEquals(List.of("1001", "1011"), optionKeys());

        signIn("jdoe", Set.of("ADMIN"), null);
        assertEquals(List.of("0", "1001", "1002", "1011"), optionKeys(), "ADMIN: all tenants");
    }

    // -------------------------------------------- page query with real rows

    /** The shape of the DEMO page statements: filters inside, tenant condition on the outer tenant_scope. */
    private static final String PAGE = "SELECT * FROM (SELECT t.tenant_id AS tenant_id, t.rec AS rec FROM rec t "
            + "WHERE ('${filter.tenant}' = '' OR t.tenant_id = '${filter.tenant}')) AS tenant_scope ORDER BY rec";

    @Test
    @DisplayName("'All' is all VISIBLE tenants; a manipulated tenant parameter returns nothing outside the scope")
    void pageQueryCannotBeWidened() throws Exception {
        signIn("west_sub.analyst", Set.of("USER"), WEST_SUB);
        assertEquals(List.of("child-1"), rows(page("")), "'All' for WEST_SUB = WEST_SUB only");
        assertEquals(List.of(), rows(page("1001")), "asking for the parent returns nothing");
        assertEquals(List.of(), rows(page("1002")), "asking for a sibling returns nothing");
        assertEquals(List.of(), rows(page("1001' OR '1'='1")), "an injected OR stays a value");

        signIn("west.analyst", Set.of("USER"), WEST);
        assertEquals(List.of("child-1", "west-1", "west-2"), rows(page("")), "'All' for WEST = WEST + WEST_SUB");
        assertEquals(List.of("child-1"), rows(page("1011")), "the sub-tenant can be selected");
        assertEquals(List.of(), rows(page("1002")));

        signIn("jdoe", Set.of("ADMIN"), null);
        assertEquals(List.of("child-1", "east-1", "west-1", "west-2"), rows(page("")));
    }

    @Test
    @DisplayName("A source without a tenant column is refused to a user unless declared tenant-free")
    void undeclaredSourceFailsClosed() {
        signIn("west.analyst", Set.of("USER"), WEST);
        DataSource bare = source(null);
        assertThrows(UnfilterableQueryException.class,
                () -> filter().apply("SELECT rec FROM rec", bare, TenantFilterService.Mode.AUTOMATIC));
        bare.setTenantKeyKind(TenantFilterService.TENANT_FREE);
        assertEquals("SELECT rec FROM rec",
                filter().apply("SELECT rec FROM rec", bare, TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("Only server code that pins an authorised tenant itself may read an undeclared source, and only inside that call")
    void callerPinnedTenantIsScopedToTheCall() {
        signIn("west.analyst", Set.of("USER"), WEST);
        DataSource bare = source(null);
        String pinned = TenantFilterService.withCallerPinnedTenant(
                () -> filter().apply("SELECT rec FROM rec WHERE tenant_key = ?", bare, TenantFilterService.Mode.AUTOMATIC));
        assertEquals("SELECT rec FROM rec WHERE tenant_key = ?", pinned);
        assertThrows(UnfilterableQueryException.class,
                () -> filter().apply("SELECT rec FROM rec", bare, TenantFilterService.Mode.AUTOMATIC),
                "after the call the refusal applies again");
    }

    // ----------------------------------------------------------------- writes

    @Test
    @DisplayName("A workflow write into a tenant outside the scope is refused")
    void writeOutsideScopeRefused() {
        signIn("west_sub.analyst", Set.of("USER"), WEST_SUB);
        TenantWriteGuard guard = new TenantWriteGuard(context(), new SQLQueryModifier(), new TenantBindingResolver(null) {
            @Override
            public Boolean hasColumn(DataSource source, String table, String column) {
                return Boolean.TRUE;
            }
        });
        String insert = "INSERT INTO marks (tenant_id, rec) VALUES (?, ?)";
        assertThrows(ForeignTenantException.class, () -> guard.check(insert, new Object[]{"1001", "x"},
                source("tenant_id"), TenantFilterService.Mode.AUTOMATIC), "child writes into parent");
        assertEquals(insert, guard.check(insert, new Object[]{"1011", "x"},
                source("tenant_id"), TenantFilterService.Mode.AUTOMATIC));

    }

    @Test
    @DisplayName("A step after a pause runs in the scope the run was started with, not unfiltered")
    void resumedRunKeepsTheStartersScope() {
        // no session: the run continues on a timer/approval thread
        String sql = "SELECT rec FROM rec";
        TenantScopeSnapshot started = TenantScopeSnapshot.of(List.of(WEST_SUB));
        String filtered = TenantContextService.withRunScope(started,
                () -> filter().apply(sql, source("tenant_id"), TenantFilterService.Mode.AUTOMATIC));
        assertTrue(filtered.contains("tenant_id IN ('1011')"), filtered);
        // a run started without any user (schedule) keeps the batch behaviour
        assertEquals(sql, TenantContextService.withRunScope(TenantScopeSnapshot.nobody(),
                () -> filter().apply(sql, source("tenant_id"), TenantFilterService.Mode.AUTOMATIC)));
        assertEquals(sql, filter().apply(sql, source("tenant_id"), TenantFilterService.Mode.AUTOMATIC));
    }

    // ---------------------------------------------------------------- helpers

    private Set<Long> visibleIds() {
        return context().visibleTenants().orElseThrow().stream().map(Tenant::getId).collect(Collectors.toSet());
    }

    @SuppressWarnings("unchecked")
    private List<String> optionKeys() {
        TenantController controller = new TenantController(new TenantService(tenantRepo(), null, null, null) {
            @Override
            public List<Tenant> findAllTenants() {
                return List.copyOf(tree);
            }
        }, null, context());
        ResponseEntity<List<VisibleTenantDTO>> answer = controller.getVisibleTenants();
        return answer.getBody().stream().map(VisibleTenantDTO::externalKey).sorted().toList();
    }

    private String page(String tenant) {
        String filled = SqlTemplateFiller.fill(PAGE, Map.of("filter.tenant", tenant),
                SqlTemplateFiller.Dialect.STANDARD, name -> null);
        return filter().apply(filled, source("tenant_id"), TenantFilterService.Mode.AUTOMATIC);
    }

    private static List<String> rows(String sql) throws Exception {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:hierarchy_" + System.nanoTime()
                + ";DB_CLOSE_DELAY=-1", "sa", "");
             Statement s = c.createStatement()) {
            s.execute("CREATE TABLE rec (tenant_id VARCHAR(16), rec VARCHAR(16))");
            s.execute("INSERT INTO rec VALUES ('1001','west-1'), ('1001','west-2'), ('1011','child-1'), ('1002','east-1')");
            List<String> found = new ArrayList<>();
            try (ResultSet rs = s.executeQuery(sql)) {
                while (rs.next()) found.add(rs.getString("rec"));
            }
            found.sort(String::compareTo);
            return found;
        }
    }

    private TenantFilterService filter() {
        return new TenantFilterService(context(), new SQLQueryModifier());
    }

    private TenantContextService context() {
        return new TenantContextService(userRepo(), tenantRepo());
    }

    private static DataSource source(String tenantColumn) {
        DataSource ds = new DataSource();
        ds.setId(1L);
        ds.setName("demo-clickhouse");
        ds.setSourceType(DataSourceType.DATABASE);
        ds.setTenantColumn(tenantColumn);
        return ds;
    }

    private static Tenant tenant(long id, String name, Long parent, String dataId) {
        Tenant t = new Tenant(name, parent);
        t.setId(id);
        t.setExternalKey(dataId);
        return t;
    }

    private Group group(long id, long tenantId) {
        Group g = new Group();
        g.setId(id);
        g.setName("g" + id);
        g.setTenant(tree.stream().filter(t -> t.getId() == tenantId).findFirst().orElseThrow());
        return g;
    }

    private void signIn(String username, Set<String> roles, Long assigned, Group... groups) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, "n/a",
                roles.stream().map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList()));
        User u = new User();
        u.setUsername(username);
        u.setActive(true);
        u.setRoles(new HashSet<>(roles));
        u.setGroups(new HashSet<>(List.of(groups)));
        if (assigned != null) {
            u.setAssignedTenant(tree.stream().filter(t -> t.getId().equals(assigned)).findFirst().orElseThrow());
        }
        signedIn = u;
    }

    private UserRepository userRepo() {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (p, m, a) -> switch (m.getName()) {
                    case "findByUsername", "findWithGroupsByUsername" ->
                            signedIn != null && signedIn.getUsername().equals(a[0]) ? Optional.of(signedIn) : Optional.empty();
                    default -> fallback(m.getReturnType());
                });
    }

    private TenantRepository tenantRepo() {
        return (TenantRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{TenantRepository.class},
                (p, m, a) -> switch (m.getName()) {
                    case "findAll" -> List.copyOf(tree);
                    case "findAllById" -> {
                        Set<Object> ids = new HashSet<>();
                        ((Iterable<?>) a[0]).forEach(ids::add);
                        yield tree.stream().filter(t -> ids.contains(t.getId())).toList();
                    }
                    case "findById" -> tree.stream().filter(t -> t.getId().equals(a[0])).findFirst();
                    case "findByExternalKey" -> tree.stream().filter(t -> a[0].equals(t.getExternalKey())).toList();
                    default -> fallback(m.getReturnType());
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

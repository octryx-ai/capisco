package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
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
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Audit finding 5: the tenant condition reaches every table a statement reads - joins, subqueries, CTE bodies and
 * set-operation branches - and a statement that cannot be read completely is refused. Checked on real rows (H2).
 */
class TenantEveryTableTest {

    private static final String MINE = "mine-secret";
    private User signedIn;

    @BeforeEach
    void logIn() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("clerk", "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_USER"))));
        User u = new User();
        u.setUsername("clerk");
        u.setRoles(new HashSet<>(Set.of("USER")));
        u.setGroups(new HashSet<Group>());
        u.setAssignedTenant(tenant());
        signedIn = u;
    }

    @AfterEach
    void purge() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("JOIN: the joined table is filtered too (another tenant's secret leaked through ON 1=1)")
    void joinedTablesAreFiltered() throws Exception {
        assertEquals(List.of(MINE), rows(scoped("SELECT c.secret FROM orders o JOIN customers c ON 1 = 1")));
        assertEquals(List.of(MINE), rows(scoped("SELECT c.secret FROM orders o, customers c")));
    }

    @Test
    @DisplayName("Subquery: a scalar or IN subquery reads only the caller's rows")
    void subqueriesAreFiltered() throws Exception {
        assertEquals(List.of(MINE), rows(scoped("SELECT (SELECT MAX(secret) FROM customers) AS s FROM orders")));
        assertEquals(List.of(MINE), rows(scoped(
                "SELECT secret FROM (SELECT secret, 1042 AS tenant_no FROM customers) AS faked")));
    }

    @Test
    @DisplayName("CTE: the table inside the body is filtered, also when the CTE shadows its name")
    void cteBodiesAreFiltered() throws Exception {
        assertEquals(List.of(MINE), rows(scoped(
                "WITH c AS (SELECT * FROM customers) SELECT c.secret FROM orders o JOIN c ON 1 = 1")));
        assertEquals(List.of(MINE), rows(scoped(
                "WITH customers AS (SELECT * FROM customers) SELECT secret FROM customers")));
    }

    @Test
    @DisplayName("UNION: every branch is filtered instead of the whole statement being refused")
    void everyBranchIsFiltered() throws Exception {
        assertEquals(List.of(MINE, MINE), rows(scoped(
                "SELECT secret FROM customers UNION ALL SELECT secret FROM customers ORDER BY 1")));
    }

    @Test
    @DisplayName("What cannot be read completely is refused: unclosed text, table functions, TABLE, unresolved joins")
    void unreadableStatementsAreRefused() {
        assertThrows(UnfilterableQueryException.class, () -> scoped("SELECT secret FROM customers WHERE x = 'open"));
        assertThrows(UnfilterableQueryException.class, () -> scoped("SELECT * FROM remote('other', db.customers)"));
        assertThrows(UnfilterableQueryException.class, () -> scoped("SELECT secret FROM orders UNION TABLE customers"));
        assertThrows(UnresolvedTenantBindingException.class,
                () -> scoped("SELECT o.id FROM orders o JOIN countries k ON k.code = o.country"));
    }

    @Test
    @DisplayName("A function that runs SQL text or reads a table by name is refused wherever it stands")
    void functionsReadingByNameAreRefused() {
        // before: these statements came back without a condition the function's own read could not escape
        assertThrows(UnfilterableQueryException.class,
                () -> scoped("SELECT query_to_xml('SELECT * FROM customers', true, false, '') FROM orders"));
        assertThrows(UnfilterableQueryException.class,
                () -> scoped("SELECT id FROM orders WHERE pg_catalog.TABLE_TO_XML('customers', true, false, '') IS NOT NULL"));
        assertThrows(UnfilterableQueryException.class, () -> scoped("SELECT dblink('other', 'SELECT 1') FROM orders"));
        assertThrows(UnfilterableQueryException.class,
                () -> scoped("SELECT joinGet('db.customers', 'secret', id) FROM orders", CLICKHOUSE));
        assertThrows(UnfilterableQueryException.class,
                () -> scoped("SELECT dictGetString('customers', 'secret', toUInt64(1)) FROM orders", CLICKHOUSE));
        assertThrows(UnfilterableQueryException.class,
                () -> scoped("SELECT id FROM orders WHERE id IN db.customers", CLICKHOUSE));
        assertDoesNotThrow(() -> scoped("SELECT position('a' IN country) FROM orders", CLICKHOUSE));
    }

    // ---------------------------------------------------------------- Helpers

    private static final String CLICKHOUSE = "com.clickhouse.jdbc.ClickHouseDriver";

    private String scoped(String sql) {
        return scoped(sql, null);
    }

    private String scoped(String sql, String driver) {
        TenantBindingResolver catalogue = new TenantBindingResolver(null) {
            @Override
            public Boolean hasColumn(DataSource source, String table, String column) {
                return !table.equalsIgnoreCase("countries");
            }
        };
        return new TenantFilterService(new TenantContextService(userStore(), tenantStore()), new SQLQueryModifier(),
                catalogue).apply(sql, source(driver), TenantFilterService.Mode.AUTOMATIC);
    }

    private static List<String> rows(String sql) throws Exception {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:every_" + System.nanoTime() + ";DB_CLOSE_DELAY=-1", "sa", "");
             Statement s = c.createStatement()) {
            s.execute("CREATE TABLE orders (id INT, tenant_no VARCHAR(8), country VARCHAR(2))");
            s.execute("CREATE TABLE customers (id INT, tenant_no VARCHAR(8), secret VARCHAR(20))");
            s.execute("INSERT INTO orders VALUES (1, '1042', 'NL'), (2, '9999', 'US')");
            s.execute("INSERT INTO customers VALUES (1, '1042', '" + MINE + "'), (2, '9999', 'their-secret')");
            List<String> out = new ArrayList<>();
            try (ResultSet rs = s.executeQuery(sql)) {
                while (rs.next()) out.add(rs.getString(1));
            }
            return out;
        }
    }

    private static DataSource source(String driver) {
        DataSource ds = new DataSource();
        ds.setDriverClass(driver);
        ds.setId(1L);
        ds.setName("business");
        ds.setSourceType(DataSourceType.DATABASE);
        ds.setTenantColumn("tenant_no");
        return ds;
    }

    private static Tenant tenant() {
        Tenant t = new Tenant("North", null);
        t.setId(70L);
        t.setExternalKey("1042");
        return t;
    }

    private UserRepository userStore() {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (p, m, a) -> "findByUsername".equals(m.getName()) && signedIn != null && signedIn.getUsername().equals(a[0])
                        ? Optional.of(signedIn) : standard(m.getReturnType()));
    }

    private TenantRepository tenantStore() {
        return (TenantRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{TenantRepository.class},
                (p, m, a) -> "findAll".equals(m.getName()) ? List.of(tenant()) : standard(m.getReturnType()));
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}

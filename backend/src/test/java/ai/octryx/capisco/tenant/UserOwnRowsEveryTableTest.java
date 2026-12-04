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
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * The user condition reaches every table that carries the user column - not only the top-level one. Before, a join,
 * a scalar subquery, a CTE or a UNION branch read the rows of every user.
 */
class UserOwnRowsEveryTableTest {

    private static final TenantFilterService.Mode AUTO = TenantFilterService.Mode.AUTOMATIC;

    @BeforeEach
    void signIn() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "demo.customer1", "n/a", List.of(new SimpleGrantedAuthority("ROLE_USER"))));
    }

    @AfterEach
    void purge() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A joined table is limited too: no notes of another user")
    void joinedTable() throws Exception {
        String sql = "SELECT n.note FROM customer_order o JOIN order_note n ON n.order_no <> o.order_no ORDER BY n.note";
        assertEquals(List.of("note 1", "note 2"), rows(filter().apply(sql, source(), AUTO)).stream().distinct().toList());
    }

    @Test
    @DisplayName("A scalar subquery counts only the user's rows")
    void scalarSubquery() throws Exception {
        String sql = "SELECT (SELECT count(*) FROM customer_order x) AS total FROM customer_order o";
        assertEquals(List.of("2", "2"), rows(filter().apply(sql, source(), AUTO)));
        assertEquals(List.of("2"), rows(filter().apply("SELECT (SELECT count(*) FROM customer_order)", source(), AUTO)));
    }

    @Test
    @DisplayName("A CTE body and every UNION branch are limited")
    void cteAndUnion() throws Exception {
        String cte = "WITH n AS (SELECT note FROM order_note) SELECT n.note FROM customer_order o, n ORDER BY n.note";
        assertEquals(List.of("note 1", "note 2"), rows(filter().apply(cte, source(), AUTO)).stream().distinct().toList());
        String union = "SELECT order_no FROM customer_order UNION SELECT order_no FROM order_note ORDER BY 1";
        assertEquals(List.of("ORD01", "ORD02"), rows(filter().apply(union, source(), AUTO)));
    }

    @Test
    @DisplayName("A table without the user column stays as it is")
    void tableWithoutTheColumn() throws Exception {
        String sql = "SELECT c.name FROM customer_order o JOIN country c ON c.code = o.country ORDER BY o.order_no";
        assertEquals(List.of("Atlantis", "Utopia"), rows(filter().apply(sql, source(), AUTO)));
    }

    @Test
    @DisplayName("Fail closed: no table takes the condition, or the statement cannot be read")
    void failClosed() {
        assertThrows(UnfilterableQueryException.class, () -> filter().apply("SELECT name FROM country", source(), AUTO));
        assertThrows(UnfilterableQueryException.class,
                () -> filter().apply("SELECT order_no FROM customer_order /* open", source(), AUTO));
        assertThrows(UnfilterableQueryException.class,
                () -> filter().apply("SELECT * FROM customer_order o, dblink('x', 'SELECT 1') d", source(), AUTO));
    }

    // ---------------------------------------------------------------- Helpers

    private static List<String> rows(String sql) throws SQLException {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:ownrows_all_" + System.nanoTime() + ";DB_CLOSE_DELAY=-1", "sa", "");
             Statement s = c.createStatement()) {
            s.execute("CREATE TABLE customer_order (order_no VARCHAR(8), owner VARCHAR(32), country VARCHAR(2))");
            s.execute("INSERT INTO customer_order VALUES ('ORD01', 'demo.customer1', 'AT'), ('ORD02', 'demo.customer1', 'UT'),"
                    + " ('ORD03', 'demo.customer2', 'AT')");
            s.execute("CREATE TABLE order_note (order_no VARCHAR(8), owner VARCHAR(32), note VARCHAR(16))");
            s.execute("INSERT INTO order_note VALUES ('ORD01', 'demo.customer1', 'note 1'), ('ORD02', 'demo.customer1', 'note 2'),"
                    + " ('ORD03', 'demo.customer2', 'note 3')");
            s.execute("CREATE TABLE country (code VARCHAR(2), name VARCHAR(16))");
            s.execute("INSERT INTO country VALUES ('AT', 'Atlantis'), ('UT', 'Utopia')");
            List<String> found = new ArrayList<>();
            try (ResultSet rs = s.executeQuery(sql)) {
                while (rs.next()) {
                    found.add(rs.getString(1));
                }
            }
            return found;
        }
    }

    private TenantFilterService filter() {
        TenantBindingResolver catalogue = new TenantBindingResolver(null) {
            @Override
            public Boolean hasColumn(DataSource source, String table, String column) {
                return !"country".equalsIgnoreCase(table);
            }
        };
        return new TenantFilterService(new TenantContextService(userStore(), tenantStore()), new SQLQueryModifier(), catalogue);
    }

    private static DataSource source() {
        DataSource ds = new DataSource();
        ds.setId(1L);
        ds.setName("self-service");
        ds.setSourceType(DataSourceType.DATABASE);
        ds.setUserColumn("owner");
        return ds;
    }

    private UserRepository userStore() {
        User u = new User();
        u.setUsername("demo.customer1");
        u.setRoles(new HashSet<>(Set.of("USER")));
        u.setGroups(new HashSet<Group>());
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (p, m, a) -> "findByUsername".equals(m.getName()) && u.getUsername().equals(a[0])
                        ? Optional.of(u) : standard(m.getReturnType()));
    }

    private TenantRepository tenantStore() {
        return (TenantRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{TenantRepository.class},
                (p, m, a) -> standard(m.getReturnType()));
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}

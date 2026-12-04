package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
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

/**
 * Data of one person ({@code DataSource.userColumn}): a end customer in an self-service page sees
 * their own orders and nobody else's - decided by the server from the signed-in user, never by what
 * the page puts into the query.
 */
class UserOwnRowsTest {

    private static final String QUERY = "SELECT order_no FROM customer_order a ORDER BY a.order_no";

    private User signedIn;

    @AfterEach
    void purge() {
        SecurityContextHolder.clearContext();
        signedIn = null;
    }

    @Test
    @DisplayName("A customer sees only their own rows")
    void aCustomerSeesOnlyTheirOwnRows() throws Exception {
        logIn("demo.customer1", "USER");

        assertEquals(List.of("ORD01", "ORD02"), rows(filter().apply(QUERY, source(), TenantFilterService.Mode.AUTOMATIC)));
    }

    @Test
    @DisplayName("The page cannot widen it - neither another name nor an OR")
    void thePageCannotWidenIt() throws Exception {
        logIn("demo.customer1", "USER");
        String widened = "SELECT order_no FROM customer_order a WHERE a.owner = 'demo.customer2' OR 1 = 1 ORDER BY a.order_no";

        // the page asks for customer2: what comes back is customer1's rows that also satisfy the page's condition
        assertEquals(List.of("ORD01", "ORD02"), rows(filter().apply(widened, source(), TenantFilterService.Mode.AUTOMATIC)));
    }

    @Test
    @DisplayName("Without a signed-in user nothing is returned - also in mode AUTOMATIC")
    void withoutAUserNothing() throws Exception {
        assertEquals(List.of(), rows(filter().apply(QUERY, source(), TenantFilterService.Mode.AUTOMATIC)));
    }

    @Test
    @DisplayName("An ADMIN is not restricted")
    void anAdminSeesAll() throws Exception {
        logIn("jdoe", "ADMIN");

        assertEquals(List.of("ORD01", "ORD02", "ORD03"), rows(filter().apply(QUERY, source(), TenantFilterService.Mode.AUTOMATIC)));
    }

    @Test
    @DisplayName("A quote in the name does not open the condition")
    void aQuoteInTheNameStaysInside() throws Exception {
        logIn("x' OR '1' = '1", "USER");

        assertEquals(List.of(), rows(filter().apply(QUERY, source(), TenantFilterService.Mode.AUTOMATIC)));
    }

    @Test
    @DisplayName("A query without a table on its top level is limited inside its subquery")
    void noTopLevelTableIsLimitedInside() throws Exception {
        logIn("demo.customer1", "USER");

        assertEquals(List.of("ORD02"), rows(filter().apply(
                "SELECT (SELECT max(order_no) FROM customer_order)", source(), TenantFilterService.Mode.AUTOMATIC)));
    }

    // ---------------------------------------------------------------- Helpers

    private void logIn(String username, String role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                username, "n/a", List.of(new SimpleGrantedAuthority("ROLE_" + role))));
        User u = new User();
        u.setUsername(username);
        u.setRoles(new HashSet<>(Set.of(role)));
        u.setGroups(new HashSet<Group>());
        signedIn = u;
    }

    private static List<String> rows(String sql) throws SQLException {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:ownrows_" + System.nanoTime() + ";DB_CLOSE_DELAY=-1", "sa", "");
             Statement s = c.createStatement()) {
            s.execute("CREATE TABLE customer_order (order_no VARCHAR(8), owner VARCHAR(32))");
            s.execute("INSERT INTO customer_order VALUES ('ORD01', 'demo.customer1'), ('ORD02', 'demo.customer1'), ('ORD03', 'demo.customer2')");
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
        return new TenantFilterService(new TenantContextService(userStore(), tenantStore()), new SQLQueryModifier());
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
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (p, m, a) -> "findByUsername".equals(m.getName()) && signedIn != null && signedIn.getUsername().equals(a[0])
                        ? Optional.of(signedIn) : standard(m.getReturnType()));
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

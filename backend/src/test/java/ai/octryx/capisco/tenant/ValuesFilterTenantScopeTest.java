package ai.octryx.capisco.tenant;

import ai.octryx.capisco.appbuilder.query.WrapperGrammar;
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
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The value-list column filter asks the server for the values of one column: a GROUP BY hull around
 * the page's registered statement.
 */
class ValuesFilterTenantScopeTest {

    /** The registered statement as the page holds it. */
    private static final String STATEMENT = "SELECT tenant_id, outcome, amount FROM rec";

    /** The hull exactly as the grid builds it (valuesFilter.distinctValuesSql), with another column's filter. */
    private static final String HULL = "SELECT \"outcome\", COUNT(*) AS \"__count\" FROM (\n" + WrapperGrammar.BASE
            + "\n) AS __dv\nWHERE (\"amount\" > ?)\nGROUP BY \"outcome\" LIMIT 201";

    private User signedIn;

    @AfterEach
    void purge() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A tenant's user counts only the values of their own tenant's rows")
    void restrictedUserSeesOnlyOwnTenantsValues() throws Exception {
        logIn("analystA", "USER", tenant(1001L, "1001"));
        String sql = scoped();
        assertTrue(sql.contains("__dv.tenant_id IN ('1001')"), sql);
        assertTrue(sql.indexOf("__dv.tenant_id") < sql.indexOf("GROUP BY"), "the condition belongs before the grouping: " + sql);
        assertEquals(Map.of("C", 1L, "Y", 2L), counts(sql, 10));

        logIn("analystB", "USER", tenant(1002L, "1002"));
        assertEquals(Map.of("D", 1L, "Y", 1L), counts(scoped(), 10));
    }

    @Test
    @DisplayName("The other column's filter still applies, as a parameter")
    void otherFiltersStayParameters() throws Exception {
        logIn("analystA", "USER", tenant(1001L, "1001"));
        assertEquals(Map.of("Y", 1L), counts(scoped(), 60));
    }

    @Test
    @DisplayName("An administrator without a tenant of their own sees the values of all tenants")
    void adminSeesAll() throws Exception {
        logIn("admin", "ADMIN", null);
        assertEquals(Map.of("C", 1L, "D", 1L, "Y", 3L), counts(scoped(), 10));
    }

    // ---------------------------------------------------------------- helpers

    /** Grammar check, statement into the hull, then the tenant filter - the order of RegisteredQueryService + DatasetQueryService. */
    private String scoped() {
        WrapperGrammar.validate(HULL);
        return filter().apply(HULL.replace(WrapperGrammar.BASE, STATEMENT), source(), TenantFilterService.Mode.AUTOMATIC);
    }

    private static Map<String, Long> counts(String sql, int minAmount) throws Exception {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:values_" + System.nanoTime() + ";DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "");
             Statement s = c.createStatement()) {
            s.execute("CREATE TABLE rec (tenant_id VARCHAR(8), outcome VARCHAR(4), amount INT)");
            s.execute("INSERT INTO rec VALUES ('1001', 'Y', 50), ('1001', 'Y', 70), ('1001', 'C', 20), ('1002', 'D', 30), ('1002', 'Y', 40), ('1001', 'N', 5)");
            Map<String, Long> out = new TreeMap<>();
            try (PreparedStatement ps = c.prepareStatement(sql)) {
                ps.setInt(1, minAmount);
                try (ResultSet rs = ps.executeQuery()) {
                    while (rs.next()) {
                        out.put(rs.getString(1), rs.getLong(2));
                    }
                }
            }
            return out;
        }
    }

    private void logIn(String name, String role, Tenant tenant) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(name, "n/a",
                List.of(new SimpleGrantedAuthority("ROLE_" + role))));
        User u = new User();
        u.setUsername(name);
        u.setRoles(new HashSet<>(Set.of(role)));
        u.setGroups(new HashSet<Group>());
        u.setAssignedTenant(tenant);
        signedIn = u;
    }

    private TenantFilterService filter() {
        TenantBindingResolver client = new TenantBindingResolver(null) {
            @Override
            public Boolean hasColumn(DataSource source, String table, String column) {
                return null;
            }
        };
        return new TenantFilterService(new TenantContextService(userStore(), tenantStore()), new SQLQueryModifier(), client);
    }

    private static DataSource source() {
        DataSource ds = new DataSource();
        ds.setId(1L);
        ds.setName("synthetic-orders");
        ds.setSourceType(DataSourceType.DATABASE);
        ds.setTenantColumn("tenant_id");
        return ds;
    }

    private static Tenant tenant(Long id, String key) {
        Tenant t = new Tenant("T" + key, null);
        t.setId(id);
        t.setExternalKey(key);
        return t;
    }

    private UserRepository userStore() {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (p, m, a) -> "findByUsername".equals(m.getName()) && signedIn != null && signedIn.getUsername().equals(a[0])
                        ? Optional.of(signedIn) : standard(m.getReturnType()));
    }

    private TenantRepository tenantStore() {
        return (TenantRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{TenantRepository.class},
                (p, m, a) -> "findAll".equals(m.getName()) ? List.of(tenant(1001L, "1001"), tenant(1002L, "1002")) : standard(m.getReturnType()));
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}

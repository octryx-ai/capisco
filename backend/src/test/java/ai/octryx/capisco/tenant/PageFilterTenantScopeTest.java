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
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The page header's tenant filter ("Period &amp; filter") is a page filter value like the filter
 * bar's: the browser names {@code filter.tenant}, the server fills it as a literal into the
 * registered statement and then puts the tenant condition of the data source on top.
 */
class PageFilterTenantScopeTest {

    /** A registered page statement as the header's pages write it: empty = all the user may see. */
    private static final String STATEMENT = "SELECT tenant_id, status FROM orders WHERE ('${filter.tenant}' = '' OR tenant_id = '${filter.tenant}')"
            + " AND booked_at >= '${filter.range.from}'";

    private User signedIn;

    @AfterEach
    void purge() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A tenant user naming another tenant in the tenant filter gets no rows of it")
    void anotherTenantIsNeverWidenedTo() throws Exception {
        logIn("analystA", "USER", tenant(1001L, "1001"));
        assertEquals(List.of(), tenantsOf(run("1002")), "the value narrows within the user's scope, it never replaces it");
    }

    @Test
    @DisplayName("All (empty) gives a tenant user their own tenant only; their own tenant narrows as expected")
    void emptyMeansOwnScope() throws Exception {
        logIn("analystA", "USER", tenant(1001L, "1001"));
        assertEquals(List.of("1001", "1001"), tenantsOf(run("")));
        assertEquals(List.of("1001", "1001"), tenantsOf(run("1001")));
    }

    @Test
    @DisplayName("An administrator may narrow to any tenant")
    void adminNarrowsToAnyTenant() throws Exception {
        logIn("admin", "ADMIN", null);
        assertEquals(List.of("1002"), tenantsOf(run("1002")));
        assertEquals(List.of("1001", "1001", "1002"), tenantsOf(run("")));
    }

    // ---------------------------------------------------------------- helpers

    private String run(String tenant) {
        Map<String, Object> values = new HashMap<>();
        values.put("filter.tenant", tenant);
        values.put("filter.range.from", "2026-11-01T00:00:00Z");
        String filled = SqlTemplateFiller.fill(STATEMENT, values, SqlTemplateFiller.Dialect.STANDARD, name -> null);
        return filter().apply(filled, source(), TenantFilterService.Mode.AUTOMATIC);
    }

    private static List<String> tenantsOf(String sql) throws Exception {
        try (Connection c = DriverManager.getConnection("jdbc:h2:mem:pf_" + System.nanoTime() + ";DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "");
             Statement s = c.createStatement()) {
            s.execute("CREATE TABLE orders (tenant_id VARCHAR(8), status VARCHAR(4), booked_at VARCHAR(24))");
            s.execute("INSERT INTO orders VALUES ('1001', 'Y', '2026-11-03T10:00:00Z'), ('1001', 'C', '2026-11-04T10:00:00Z'),"
                    + " ('1002', 'D', '2026-11-04T11:00:00Z'), ('1001', 'N', '2026-10-01T10:00:00Z')");
            List<String> out = new ArrayList<>();
            try (ResultSet rs = s.executeQuery(sql)) {
                while (rs.next()) out.add(rs.getString(1));
            }
            Collections.sort(out);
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

package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The DEMO pages (overview, customer, order) end every statement as SELECT * FROM (...) AS
 * tenant_scope, with the filters' WITH and all joins inside.
 */
class TenantScopedPageQueryTest {

    private static final String SHAPE =
            "SELECT * FROM (WITH toUInt32OrZero(trim(BOTH ' ' FROM '')) AS f_tenant, 7 AS f_days"
                + " SELECT t.tenant_id AS tenant_id, t.order_id AS order_id FROM (SELECT tenant_id,"
                + " order_id FROM demo.orders FINAL WHERE order_date >= today() - f_days AND"
                + " (f_tenant = 0 OR tenant_id = f_tenant)) AS t LEFT JOIN (SELECT tenant_id,"
                + " order_id, mark FROM demo.flags FINAL) AS m ON m.tenant_id = t.tenant_id AND"
                + " m.order_id = t.order_id WHERE 1 = 1) AS tenant_scope ORDER BY order_id DESC";

    private User signedIn;

    @BeforeEach
    void logIn() {
        SecurityContextHolder.getContext()
                .setAuthentication(
                        new UsernamePasswordAuthenticationToken(
                                "analystA",
                                "n/a",
                                List.of(new SimpleGrantedAuthority("ROLE_USER"))));
        User u = new User();
        u.setUsername("analystA");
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
    void theConditionLandsOnTheTenantScopeOfAScopedPageQuery() {
        String filtered = filter().apply(SHAPE, source(), TenantFilterService.Mode.AUTOMATIC);
        assertTrue(filtered.contains("tenant_scope.tenant_id IN ('1001')"), filtered);
        // the outer condition stays, and every table inside carries its own: the scope column alone could be faked
        assertEquals(3, count(filtered, "IN ('1001')"), filtered);
        assertTrue(
                filtered.contains(
                        "FROM (SELECT * FROM demo.orders AS capisco_ts_1 FINAL WHERE"
                            + " capisco_ts_1.tenant_id IN ('1001')) orders"),
                filtered);
        assertTrue(
                filtered.contains(
                        "FROM (SELECT * FROM demo.flags AS capisco_ts_2 FINAL WHERE"
                            + " capisco_ts_2.tenant_id IN ('1001')) flags"),
                filtered);
    }

    @Test
    void everyGeneratedPageQueryIsRestrictedToTheUsersTenant() throws Exception {
        String dir = System.getenv("CAPISCO_PAGE_LAYOUTS");
        if (dir == null || dir.isBlank()) return;
        List<String> unrestricted = new ArrayList<>();
        int checked = 0;
        try (var files = Files.list(Path.of(dir))) {
            for (Path file : files.filter(f -> f.toString().endsWith(".json")).toList()) {
                for (String sql : statements(Files.readString(file))) {
                    if (!sql.contains("AS tenant_scope")) continue;
                    checked++;
                    String filtered = filter().apply(sql, source(), TenantFilterService.Mode.AUTOMATIC);
                    if (!filtered.contains("tenant_scope.tenant_id IN ('1001')"))
                        unrestricted.add(
                                file.getFileName()
                                        + ": "
                                        + sql.substring(0, Math.min(160, sql.length())));
                }
            }
        }
        System.out.println("tenant-scoped page statements checked: " + checked);
        assertTrue(checked > 0, "no scoped statements found in " + dir);
        assertTrue(unrestricted.isEmpty(), "not restricted: " + unrestricted);
    }

    // ---------------------------------------------------------------- helpers

    /** "sql" and "query" values of a layout, also inside JSON strings. */
    private static List<String> statements(String json) throws Exception {
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        List<String> out = new ArrayList<>();
        collect(mapper.readTree(json), mapper, out);
        return out;
    }

    private static void collect(com.fasterxml.jackson.databind.JsonNode node, com.fasterxml.jackson.databind.ObjectMapper mapper, List<String> out) {
        if (node.isObject()) {
            node.fields()
                    .forEachRemaining(
                            e -> {
                                if ((e.getKey().equals("sql") || e.getKey().equals("query"))
                                        && e.getValue().isTextual()) out.add(e.getValue().asText());
                                else collect(e.getValue(), mapper, out);
                            });
        } else if (node.isArray()) {
            node.forEach(n -> collect(n, mapper, out));
        }
    }

    private static int count(String text, String part) {
        Matcher m = Pattern.compile(Pattern.quote(part)).matcher(text);
        int n = 0;
        while (m.find()) n++;
        return n;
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
        ds.setName("demo-clickhouse");
        ds.setSourceType(DataSourceType.DATABASE);
        ds.setTenantColumn("tenant_id");
        return ds;
    }

    private static Tenant tenant() {
        Tenant t = new Tenant("EAST", null);
        t.setId(1001L);
        t.setExternalKey("1001");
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

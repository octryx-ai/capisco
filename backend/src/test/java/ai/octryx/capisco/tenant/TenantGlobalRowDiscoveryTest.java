package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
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
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Who tells an administrator WHERE rows without a tenant are? The loose end. */
class TenantGlobalRowDiscoveryTest {

    private static final String COLUMN = "tenant_no";
    private static final String OWN = "1042";

    /**
     * Three invented tables in different situations:
     * <ul>
     *   <li>{@code setting} - nullable column, 2 rows without a tenant</li>
     *   <li>{@code feature} - nullable column, 1 row without a tenant</li>
     *   <li>{@code booking} - column NOT NULL, so it is impossible there</li>
     * </ul>
     */
    private static final String[] SETUP = {
            "CREATE TABLE IF NOT EXISTS setting (setting_key VARCHAR(40), " + COLUMN + " VARCHAR(10))",
            "INSERT INTO setting VALUES ('own', '" + OWN + "')",
            "INSERT INTO setting VALUES ('global_a', NULL)",
            "INSERT INTO setting VALUES ('global_b', NULL)",

            "CREATE TABLE IF NOT EXISTS feature (name VARCHAR(40), " + COLUMN + " VARCHAR(10))",
            "INSERT INTO feature VALUES ('own', '" + OWN + "')",
            "INSERT INTO feature VALUES ('global', NULL)",

            "CREATE TABLE IF NOT EXISTS booking (ref VARCHAR(40), " + COLUMN + " VARCHAR(10) NOT NULL)",
            "INSERT INTO booking VALUES ('b1', '" + OWN + "')",

            "CREATE TABLE IF NOT EXISTS unread (label VARCHAR(40), " + COLUMN + " VARCHAR(10))",
            "INSERT INTO unread VALUES ('nobody reads me', NULL)"
    };

    /** One database for the whole test - the counting reads from it. */
    private Connection h2;
    private User signedIn;

    @BeforeEach
    void setUp() throws SQLException {
        h2 = DriverManager.getConnection(
                "jdbc:h2:mem:globalefinden_" + System.nanoTime() + ";DB_CLOSE_DELAY=-1", "sa", "");
        try (Statement s = h2.createStatement()) {
            for (String statement : SETUP) {
                s.execute(statement);
            }
        }

        List<SimpleGrantedAuthority> permissions = List.of(new SimpleGrantedAuthority("ROLE_USER"));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("clerk", "n/a", permissions));
        User u = new User();
        u.setUsername("clerk");
        u.setRoles(new HashSet<>(Set.of("USER")));
        u.setGroups(new HashSet<Group>());
        u.setAssignedTenant(tenant());
        this.signedIn = u;
    }

    @AfterEach
    void purge() throws SQLException {
        SecurityContextHolder.clearContext();
        signedIn = null;
        if (h2 != null) {
            h2.close();
        }
    }

    // ------------------------------------------------------------ The core

    @Test
    @DisplayName("What was read gets reported - with the number of rows without a tenant")
    void whatWasReadIsReported() {
        TenantBindingResolver client = client();
        read(client, "SELECT setting_key FROM setting e");

        List<TenantBindingResolver.GlobalRowCandidate> findings = client.globalRowCandidates(source());

        assertEquals(1, findings.size(), findings.toString());
        assertEquals("setting", findings.get(0).table());
        assertEquals(COLUMN, findings.get(0).column());
        assertEquals(2L, findings.get(0).rows());
    }

    /** The actual promise: no run over the catalogue. */
    @Test
    @DisplayName("A table that nobody reads is not reported")
    void unreadOnesAreNotReported() {
        TenantBindingResolver client = client();
        read(client, "SELECT setting_key FROM setting e");

        List<String> names = client.globalRowCandidates(source()).stream()
                .map(TenantBindingResolver.GlobalRowCandidate::table).toList();

        assertFalse(names.contains("unread"), names.toString());
    }

    @Test
    @DisplayName("Without a single table having been read there is nothing to report")
    void nothingWithoutTraffic() {
        assertTrue(client().globalRowCandidates(source()).isEmpty());
    }

    @Test
    @DisplayName("The biggest table stands at the top - that is where the decision is most urgent")
    void sortedByRowCount() {
        TenantBindingResolver client = client();
        read(client, "SELECT name FROM feature m");
        read(client, "SELECT setting_key FROM setting e");

        List<TenantBindingResolver.GlobalRowCandidate> findings = client.globalRowCandidates(source());

        assertEquals(List.of("setting", "feature"),
                findings.stream().map(TenantBindingResolver.GlobalRowCandidate::table).toList());
    }

    // -------------------------------------------------------- The filters

    @Test
    @DisplayName("A NOT NULL column is not reported - it is impossible there")
    void aNotNullColumnIsNotReported() {
        TenantBindingResolver client = client();
        read(client, "SELECT ref FROM booking b");

        assertTrue(client.globalRowCandidates(source()).isEmpty(),
                "booking." + COLUMN + " is NOT NULL - no global row can sit there");
    }

    @Test
    @DisplayName("A table without empty rows is not reported - a work list, not a listing")
    void notReportedWhenThereAreNoEmptyRows() throws SQLException {
        try (Statement s = h2.createStatement()) {
            s.execute("DELETE FROM setting WHERE " + COLUMN + " IS NULL");
        }
        TenantBindingResolver client = client();
        read(client, "SELECT setting_key FROM setting e");

        assertTrue(client.globalRowCandidates(source()).isEmpty());
    }

    /**
     * Where the decision has already been made there is nothing left to report -
     * otherwise the finding would sit in the work queue forever and the
     * administrator would learn to overlook it.
     */
    @Test
    @DisplayName("A table with a rule already set is no longer reported")
    void alreadyDecidedOnesAreNotReported() {
        TenantBindingResolver client = client(ownColumnWithGlobal());
        read(client, "SELECT setting_key FROM setting e");

        assertTrue(client.globalRowCandidates(source()).isEmpty());
    }

    @Test
    @DisplayName("A table assessed as tenant-free is not reported")
    void notReportedWithoutATenant() {
        TenantTableRule rule = new TenantTableRule();
        rule.setId(9L);
        rule.setDatasourceId(1L);
        rule.setTableName("setting");
        rule.setBindingKind(TenantBindingKind.NO_TENANT);

        TenantBindingResolver client = client(rule);
        read(client, "SELECT setting_key FROM setting e");

        assertTrue(client.globalRowCandidates(source()).isEmpty());
    }

    @Test
    @DisplayName("forget() clears the record - otherwise a new rule would only take effect after a restart")
    void forgetClearsTheRecordedState() {
        TenantBindingResolver client = client();
        read(client, "SELECT setting_key FROM setting e");
        assertFalse(client.globalRowCandidates(source()).isEmpty());

        client.forget(1L);

        assertTrue(client.globalRowCandidates(source()).isEmpty());
    }

    // ------------------------------------------------------------ Scaffolding

    /** Send a query through the tenant filter - the record is created in the process. */
    private void read(TenantBindingResolver client, String sql) {
        new TenantFilterService(
                new TenantContextService(userStore(), tenantStore()),
                new SQLQueryModifier(), client)
                .apply(sql, source(), TenantFilterService.Mode.AUTOMATIC);
    }

    /** The TenantBindingResolver with a DataAccess onto the H2 database of this test. */
    private TenantBindingResolver client(TenantTableRule... rules) {
        return new TenantBindingResolver(access(), ruleStore(rules));
    }

    /** Passes the queries through to the H2 database of the test. */
    private DirectQueryService access() {
        return new DirectQueryService(null, null) {
            @Override
            public boolean isScylla(DataSource ds) {
                return false;
            }

            @Override
            public List<Map<String, Object>> query(DataSource ds, String sql, Object... parameter) {
                try (var stmt = h2.prepareStatement(sql)) {
                    for (int i = 0; i < parameter.length; i++) {
                        stmt.setObject(i + 1, parameter[i]);
                    }
                    try (ResultSet rs = stmt.executeQuery()) {
                        ResultSetMetaData header = rs.getMetaData();
                        List<Map<String, Object>> rows = new ArrayList<>();
                        while (rs.next()) {
                            Map<String, Object> row = new HashMap<>();
                            for (int i = 1; i <= header.getColumnCount(); i++) {
                                row.put(header.getColumnLabel(i), rs.getObject(i));
                            }
                            rows.add(row);
                        }
                        return rows;
                    }
                } catch (SQLException unreadable) {
                    throw new IllegalStateException(sql, unreadable);
                }
            }

            @Override
            public List<Map<String, Object>> query(DataSource ds, String sql) {
                return query(ds, sql, new Object[0]);
            }
        };
    }

    private static TenantTableRule ownColumnWithGlobal() {
        TenantTableRule r = new TenantTableRule();
        r.setId(1L);
        r.setDatasourceId(1L);
        r.setTableName("setting");
        r.setBindingKind(TenantBindingKind.OWN_COLUMN);
        r.setGlobalRows(true);
        return r;
    }

    private DataSource source() {
        DataSource ds = new DataSource();
        ds.setId(1L);
        ds.setName("business-data");
        ds.setSourceType(DataSourceType.DATABASE);
        ds.setTenantColumn(COLUMN);
        return ds;
    }

    private static Tenant tenant() {
        Tenant t = new Tenant("North", null);
        t.setId(70L);
        t.setExternalKey(OWN);
        return t;
    }

    private TenantTableRuleRepository ruleStore(TenantTableRule... rules) {
        List<TenantTableRule> all = new ArrayList<>(List.of(rules));
        return (TenantTableRuleRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{TenantTableRuleRepository.class},
                (p, m, a) -> switch (m.getName()) {
                    case "findByDatasourceIdOrderByTableNameAsc" -> all;
                    case "save" -> a[0];
                    default -> standard(m.getReturnType());
                });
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
                        ? List.of(tenant()) : standard(m.getReturnType()));
    }

    private static Object standard(Class<?> type) {
        if (!type.isPrimitive()) {
            return Optional.class.equals(type) ? Optional.empty()
                    : List.class.equals(type) ? List.of() : null;
        }
        if (boolean.class.equals(type)) return false;
        if (long.class.equals(type)) return 0L;
        if (int.class.equals(type)) return 0;
        return null;
    }
}

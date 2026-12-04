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
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** An empty tenant column: deliberately global, or simply broken? The finding. */
class TenantGlobalRowsTest {

    private static final String COLUMN = "tenant_no";
    /** The tenant of the logged-in user. */
    private static final String OWN = "1042";
    /** A tenant that does not belong to the user - the counter-check. */
    private static final String FOREIGN = "9000";

    private static final String QUERY = "SELECT setting_key FROM setting e ORDER BY e.setting_key";

    private User signedIn;

    @BeforeEach
    void logIn() {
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
    void purge() {
        SecurityContextHolder.clearContext();
        signedIn = null;
    }

    // ------------------------------------------------- Reading: real rows

    @Test
    @DisplayName("Without the setting the global row drops out - the finding itself")
    void withoutTheSettingTheGlobalRowDropsOut() throws Exception {
        TenantTableRule rule = ownColumn(false);

        List<String> visible = rows(filter(rule)
                .apply(QUERY, source(), TenantFilterService.Mode.AUTOMATIC));

        // Only one's own row. That is precisely the symptom: the default
        // "speechless" reads to the user like "not configured".
        assertEquals(List.of("own"), visible);
    }

    @Test
    @DisplayName("With the setting the global row is included - the foreign one is not")
    void withTheSettingTheGlobalRowIsIncluded() throws Exception {
        TenantTableRule rule = ownColumn(true);

        List<String> visible = rows(filter(rule)
                .apply(QUERY, source(), TenantFilterService.Mode.AUTOMATIC));

        // The counter-check sits in the same assertion: "foreign" is missing.
        // Had the condition come out too wide, it would stand here.
        assertEquals(List.of("global", "own"), visible);
    }

    @Test
    @DisplayName("The restriction of the query stays in force for the global row too")
    void anExistingConditionAlsoCoversGlobalRows() throws Exception {
        // The dangerous mistake when appending an OR: "(everything existing and mine) OR global" -
        // the restriction of the page would be lifted for the global rows.
        TenantTableRule rule = ownColumn(true);
        String withWhere = "SELECT setting_key FROM setting e WHERE e.setting_key = 'own'"
                + " ORDER BY e.setting_key";

        List<String> visible = rows(filter(rule)
                .apply(withWhere, source(), TenantFilterService.Mode.AUTOMATIC));

        assertEquals(List.of("own"), visible);
    }

    @Test
    @DisplayName("Over the parent record the same applies: a parent record without a tenant is global")
    void aParentRowWithoutTenantIsGlobal() throws Exception {
        TenantTableRule rule = parentRule(true);
        String viaParent = "SELECT text FROM note n ORDER BY n.text";

        List<String> visible = rows(filter(rule)
                .apply(viaParent, source(), TenantFilterService.Mode.AUTOMATIC));

        assertEquals(List.of("note a: own", "note c: global"), visible);
    }

    @Test
    @DisplayName("Without the setting the parent path stays as narrow as before")
    void aParentRowWithoutTheSettingStaysNarrow() throws Exception {
        TenantTableRule rule = parentRule(false);
        String viaParent = "SELECT text FROM note n ORDER BY n.text";

        List<String> visible = rows(filter(rule)
                .apply(viaParent, source(), TenantFilterService.Mode.AUTOMATIC));

        assertEquals(List.of("note a: own"), visible);
    }

    // ------------------------------------------------- Reading: the limits

    @Test
    @DisplayName("Without a stored rule an empty tenant column is NEVER global")
    void neverGlobalWithoutARule() {
        // The catalogue only says that the column exists. Whether NULL means
        // "applies to all" there is beyond it - and it must not guess.
        TenantBindingResolver catalogOnly = new TenantBindingResolver(null, ruleStore()) {
            @Override
            public Boolean hasColumn(DataSource q, String table, String column) {
                return true;
            }
        };

        String result = filterWith(catalogOnly)
                .apply(QUERY, source(), TenantFilterService.Mode.AUTOMATIC);

        assertFalse(result.contains("IS NULL"), result);
    }

    @Test
    @DisplayName("Mode ALWAYS without a logged-in user returns NOTHING - nothing global either")
    void alwaysWithoutAUserReturnsNoGlobalRowsEither() throws Exception {
        // ALWAYS means "runs only in the name of a user". Without one the result
        // must be empty; "a bit" would be read as the state of the data.
        SecurityContextHolder.clearContext();
        TenantTableRule rule = ownColumn(true);

        String result = filter(rule)
                .apply(QUERY, source(), TenantFilterService.Mode.ALWAYS);

        assertFalse(result.contains("IS NULL"), result);
        assertTrue(rows(result).isEmpty(), result);
    }

    @Test
    @DisplayName("The comparison is parenthesised - otherwise the OR hangs on the wrong end")
    void theComparisonIsParenthesised() {
        String result = filter(ownColumn(true))
                .apply(QUERY, source(), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(result.contains("(e." + COLUMN + " IS NULL OR e." + COLUMN + " IN ('"
                + OWN + "'))"), result);
    }

    // ------------------------------------------------------------ Writing

    @Test
    @DisplayName("An INSERT of a global row is rejected - with a reason of its own")
    void insertingAGlobalRowIsRejected() {
        ForeignTenantException error = assertThrows(ForeignTenantException.class,
                () -> guard(ownColumn(true)).check(
                        "INSERT INTO setting (setting_key, " + COLUMN + ") VALUES ('fresh', NULL)",
                        new Object[0], source(), TenantFilterService.Mode.AUTOMATIC));

        // An explicit NULL must report a global row, not "the value is an expression".
        assertEquals(ForeignTenantException.KEY_GLOBAL_ROW, error.getKey());
    }

    @Test
    @DisplayName("A NULL passed as a parameter is a global row as well, not an expression")
    void nullAsAParameterIsAGlobalRow() {
        ForeignTenantException error = assertThrows(ForeignTenantException.class,
                () -> guard(ownColumn(true)).check(
                        "INSERT INTO setting (setting_key, " + COLUMN + ") VALUES (?, ?)",
                        new Object[]{"new", null}, source(),
                        TenantFilterService.Mode.AUTOMATIC));

        assertEquals(ForeignTenantException.KEY_GLOBAL_ROW, error.getKey());
    }

    @Test
    @DisplayName("Moving one of your own rows into the global space is rejected")
    void updatingToNullIsRejected() {
        ForeignTenantException error = assertThrows(ForeignTenantException.class,
                () -> guard(ownColumn(true)).check(
                        "UPDATE setting SET " + COLUMN + " = NULL WHERE key = 'own'",
                        new Object[0], source(), TenantFilterService.Mode.AUTOMATIC));

        assertEquals(ForeignTenantException.KEY_GLOBAL_ROW, error.getKey());
    }

    @Test
    @DisplayName("Reading and writing are NOT symmetric: an UPDATE never hits the global row")
    void updateNeverHitsTheGlobalRow() throws Exception {
        // The read rule is switched on - the condition of the write path must still not get an IS
        // NULL.
        String checked = guard(ownColumn(true)).check(
                "UPDATE setting SET setting_key = 'changed' WHERE " + COLUMN + " IS NULL",
                new Object[0], source(), TenantFilterService.Mode.AUTOMATIC);

        assertFalse(checked.contains("IS NULL OR"), checked);
        assertTrue(checked.contains("setting." + COLUMN + " IN ('" + OWN + "')"), checked);
        assertEquals(0, execute(checked), "the global row must not be hit");
    }

    @Test
    @DisplayName("A DELETE never hits the global row either")
    void deleteNeverHitsTheGlobalRow() throws Exception {
        String checked = guard(ownColumn(true)).check(
                "DELETE FROM setting WHERE " + COLUMN + " IS NULL",
                new Object[0], source(), TenantFilterService.Mode.AUTOMATIC);

        assertEquals(0, execute(checked), "the global row must not be deleted");
    }

    // ------------------------------------------------------------- Maintenance

    @Test
    @DisplayName("The setting cannot be made for 'no TenantBindingKind'")
    void withoutTenantAndGlobalContradictEachOther() {
        TenantTableRule rule = new TenantTableRule();
        rule.setTableName("setting");
        rule.setBindingKind(TenantBindingKind.NO_TENANT);
        rule.setGlobalRows(true);

        // There nothing is filtered at all - the setting would be an assurance
        // that does nothing, and the next reader would take it for a separation
        // that does not exist.
        assertThrows(IllegalArgumentException.class,
                () -> maintenance(true).save(1L, rule));
    }

    @Test
    @DisplayName("On a NOT NULL column the setting is rejected")
    void aNotNullColumnIsRejected() {
        // There cannot be a global row there at all. The setting would be
        // decoration - and would quietly take effect as soon as someone makes
        // the column nullable later.
        assertThrows(IllegalArgumentException.class,
                () -> maintenance(false).save(1L, ownColumn(true)));
    }

    @Test
    @DisplayName("On a nullable column it is saved")
    void aNullableColumnIsSaved() {
        TenantTableRule saved = maintenance(true).save(1L, ownColumn(true));

        assertTrue(saved.isGlobalRows());
    }

    @Test
    @DisplayName("A parent key kind PROPERTY is refused without a defined property and saved with one")
    void aParentKeyPropertyMustExist() {
        TenantTableRuleService maintenance = maintenance(true);
        maintenance.setTenantProperties(TenantKeyProperties.defined());

        TenantTableRule withoutKey = ownColumn(false);
        withoutKey.setParentKeyKind(TenantKeyKind.PROPERTY_NAME);
        assertThrows(IllegalArgumentException.class, () -> maintenance.save(1L, withoutKey));

        TenantTableRule unknown = ownColumn(false);
        unknown.setParentKeyKind(TenantKeyKind.PROPERTY_NAME);
        unknown.setParentKeyProperty("no_such_property");
        assertThrows(IllegalArgumentException.class, () -> maintenance.save(1L, unknown));

        TenantTableRule retired = ownColumn(false);
        retired.setParentKeyKind("SOMETHING_ELSE");
        assertThrows(IllegalArgumentException.class, () -> maintenance.save(1L, retired));

        TenantTableRule known = ownColumn(false);
        known.setParentKeyKind(TenantKeyKind.PROPERTY_NAME);
        known.setParentKeyProperty(TenantKeyProperties.PARTNER_ID);
        assertEquals(TenantKeyProperties.PARTNER_ID, maintenance.save(1L, known).getParentKeyProperty());

        // A property key beside another kind is dropped, not kept as a dormant setting.
        TenantTableRule dataId = ownColumn(false);
        dataId.setParentKeyKind(TenantKeyKind.DATA_ID_NAME);
        dataId.setParentKeyProperty(TenantKeyProperties.PARTNER_ID);
        assertEquals(null, maintenance.save(1L, dataId).getParentKeyProperty());
    }

    // ---------------------------------------------------------------- Helpers

    /** The invented rows - one own, one foreign, one global. */
    private static final String[] SETUP = {
            "CREATE TABLE setting (setting_key VARCHAR(32), " + COLUMN + " VARCHAR(16))",
            "INSERT INTO setting VALUES ('own', '" + OWN + "')",
            "INSERT INTO setting VALUES ('foreign', '" + FOREIGN + "')",
            "INSERT INTO setting VALUES ('global', NULL)",
            // The parent path: notes hang off operations, the tenant sits on the
            // operation. An operation without a tenant is the global case.
            "CREATE TABLE operation (id INT, " + COLUMN + " VARCHAR(16))",
            "INSERT INTO operation VALUES (1, '" + OWN + "')",
            "INSERT INTO operation VALUES (2, '" + FOREIGN + "')",
            "INSERT INTO operation VALUES (3, NULL)",
            "CREATE TABLE note (text VARCHAR(32), operation_id INT)",
            "INSERT INTO note VALUES ('note a: own', 1)",
            "INSERT INTO note VALUES ('note b: foreign', 2)",
            "INSERT INTO note VALUES ('note c: global', 3)"
    };

    /** Runs the finished query against the invented rows. */
    private static List<String> rows(String sql) throws SQLException {
        try (Connection c = h2(); Statement s = c.createStatement();
             ResultSet rs = s.executeQuery(sql)) {
            List<String> found = new ArrayList<>();
            while (rs.next()) {
                found.add(rs.getString(1));
            }
            return found;
        }
    }

    /** Runs a writing statement and returns the number of rows hit. */
    private static int execute(String sql) throws SQLException {
        try (Connection c = h2(); Statement s = c.createStatement()) {
            return s.executeUpdate(sql);
        }
    }

    /** A fresh database per call - tests must not influence one another. */
    private static Connection h2() throws SQLException {
        Connection c = DriverManager.getConnection(
                "jdbc:h2:mem:globalrows_" + System.nanoTime() + ";DB_CLOSE_DELAY=-1", "sa", "");
        try (Statement s = c.createStatement()) {
            for (String statement : SETUP) {
                s.execute(statement);
            }
        }
        return c;
    }

    private TenantFilterService filter(TenantTableRule... rules) {
        return filterWith(client(rules));
    }

    private TenantFilterService filterWith(TenantBindingResolver client) {
        return new TenantFilterService(
                new TenantContextService(userStore(), tenantStore()),
                new SQLQueryModifier(), client);
    }

    private TenantWriteGuard guard(TenantTableRule... rules) {
        return new TenantWriteGuard(
                new TenantContextService(userStore(), tenantStore()),
                new SQLQueryModifier(), client(rules));
    }

    private TenantTableRuleService maintenance(boolean columnIsNullable) {
        TenantBindingResolver client = new TenantBindingResolver(null, ruleStore()) {
            @Override
            public Boolean hasColumn(DataSource q, String table, String column) {
                return true;
            }

            @Override
            public Boolean isNullable(DataSource q, String table, String column) {
                return columnIsNullable;
            }
        };
        return new TenantTableRuleService(ruleStore(), sourceStore(), client);
    }

    private TenantBindingResolver client(TenantTableRule... rules) {
        return new TenantBindingResolver(null, ruleStore(rules)) {
            @Override
            public Boolean hasColumn(DataSource q, String table, String column) {
                return true;
            }
        };
    }

    private static TenantTableRule ownColumn(boolean global) {
        TenantTableRule r = new TenantTableRule();
        r.setId(1L);
        r.setDatasourceId(1L);
        r.setTableName("setting");
        r.setBindingKind(TenantBindingKind.OWN_COLUMN);
        r.setGlobalRows(global);
        return r;
    }

    private static TenantTableRule parentRule(boolean global) {
        TenantTableRule r = new TenantTableRule();
        r.setId(2L);
        r.setDatasourceId(1L);
        r.setTableName("note");
        r.setBindingKind(TenantBindingKind.PARENT_ROW);
        r.setLocalColumn("operation_id");
        r.setParentTable("operation");
        r.setParentKeyColumn("id");
        r.setGlobalRows(global);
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
                    // On save the input is returned - it is the maintenance check
                    // that is under test, not the storage.
                    case "save" -> a[0];
                    default -> standard(m.getReturnType());
                });
    }

    private ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository
            sourceStore() {
        return (ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository)
                Proxy.newProxyInstance(getClass().getClassLoader(),
                        new Class<?>[]{ai.octryx.capisco.datamanagement.datasource
                                .repository.DataSourceRepository.class},
                        (p, m, a) -> "findById".equals(m.getName())
                                ? Optional.of(source()) : standard(m.getReturnType()));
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
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}

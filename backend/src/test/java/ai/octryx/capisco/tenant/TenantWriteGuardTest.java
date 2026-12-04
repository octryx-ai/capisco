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
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The tenant boundary on the WRITE PATH. */
class TenantWriteGuardTest {

    /** Invented identifiers; the real ones appear nowhere in this test. */
    private static final String OWN = "1042";
    private static final String FOREIGN = "9999";
    private static final String COLUMN = "tenant_no";
    private static final String TABLE = "operation";
    /** A table that does NOT carry the tenant itself. */
    private static final String NO_TENANT = "operation_extra";

    private User signedIn;

    @AfterEach
    void purge() {
        SecurityContextHolder.clearContext();
        signedIn = null;
    }

    // ---------------------------------------------------------------- INSERT

    @Test
    @DisplayName("An INSERT with a foreign tenant is rejected")
    void insertWithAForeignTenantIsRejected() {
        logIn();

        ForeignTenantException refused = assertThrows(ForeignTenantException.class, () ->
                guard().check(
                        "INSERT INTO " + TABLE + " (id, " + COLUMN + ", amount) VALUES (?, ?, ?)",
                        new Object[]{1, FOREIGN, 100},
                        source(COLUMN), TenantFilterService.Mode.AUTOMATIC));

        assertEquals(ForeignTenantException.KEY_FOREIGN_TENANT, refused.getKey());
        assertTrue(refused.getMessage().contains(FOREIGN), refused.getMessage());
    }

    @Test
    @DisplayName("An INSERT with your own tenant goes through unchanged")
    void insertWithYourOwnTenantPassesThrough() {
        logIn();

        String sql = "INSERT INTO " + TABLE + " (id, " + COLUMN + ", amount) VALUES (?, ?, ?)";
        assertEquals(sql, guard().check(sql, new Object[]{1, OWN, 100},
                source(COLUMN), TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("An INSERT without the tenant column in the column list is rejected")
    void insertWithoutTheTenantColumnIsRejected() {
        logIn();

        ForeignTenantException refused = assertThrows(ForeignTenantException.class, () ->
                guard().check("INSERT INTO " + TABLE + " (id, amount) VALUES (?, ?)",
                        new Object[]{1, 100}, source(COLUMN), TenantFilterService.Mode.AUTOMATIC));

        assertEquals(ForeignTenantException.KEY_WITHOUT_TENANT, refused.getKey());
    }

    @Test
    @DisplayName("The tenant is read at the right position, even with casts in front of it")
    void findsTheParameterForTheColumn() {
        logIn();

        // The tenant column sits in third place, preceded by a conversion and a
        // CASE with a question mark of its own: whoever counts the question
        // marks wrongly checks the wrong value - and lets the real one through.
        String sql = "INSERT INTO " + TABLE + " (id, kind, " + COLUMN + ", amount)"
                + " VALUES (?, CASE WHEN ?::text = 'x' THEN 2 ELSE 1 END, ?::int, ?)";

        assertEquals(sql, guard().check(sql, new Object[]{1, "x", OWN, 100},
                source(COLUMN), TenantFilterService.Mode.AUTOMATIC));

        assertThrows(ForeignTenantException.class, () ->
                guard().check(sql, new Object[]{1, "x", FOREIGN, 100},
                        source(COLUMN), TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("A table without a tenant column stays untouched")
    void aTableWithoutATenantColumnIsLeftUntouched() {
        logIn();

        // Not every table of a tenant-carrying source carries the tenant itself - a child table
        // hangs off the key of its parent record.
        String sql = "INSERT INTO " + NO_TENANT + " (id, note) VALUES (?, ?)";
        assertEquals(sql, guard().check(sql, new Object[]{1, "text"},
                source(COLUMN), TenantFilterService.Mode.AUTOMATIC));
    }

    // ---------------------------------------------------------------- UPDATE

    @Test
    @DisplayName("An UPDATE gets the tenant condition - before the RETURNING")
    void updateGetsTheConditionBeforeReturning() {
        logIn();

        String checked = guard().check(
                "UPDATE " + TABLE + " SET amount = ? WHERE id = ? RETURNING amount",
                new Object[]{100, 1}, source(COLUMN), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(checked.contains(TABLE + "." + COLUMN + " IN ('" + OWN + "')"), checked);
        assertTrue(checked.indexOf(COLUMN + " IN") < checked.indexOf("RETURNING"),
                "Behind the RETURNING the condition would only be a syntax error: " + checked);
    }

    @Test
    @DisplayName("An UPDATE with an alias qualifies over the alias")
    void updateWithAnAlias() {
        logIn();

        String checked = guard().check(
                "UPDATE " + TABLE + " v SET amount = ? WHERE v.id = ?",
                new Object[]{100, 1}, source(COLUMN), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(checked.contains("v." + COLUMN + " IN ('" + OWN + "')"), checked);
    }

    @Test
    @DisplayName("An UPDATE that moves the tenant of the row is rejected")
    void updateMayNotMoveTheTenant() {
        logIn();

        // The WHERE condition says WHICH rows are hit - not who owns them
        // afterwards. Without this check a flow could hand a row of its own over
        // to a foreign tenant.
        assertThrows(ForeignTenantException.class, () ->
                guard().check("UPDATE " + TABLE + " SET " + COLUMN + " = ? WHERE id = ?",
                        new Object[]{FOREIGN, 1}, source(COLUMN),
                        TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("A DELETE gets the tenant condition")
    void deleteGetsTheCondition() {
        logIn();

        String checked = guard().check("DELETE FROM " + TABLE + " WHERE id = ?",
                new Object[]{1}, source(COLUMN), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(checked.contains(TABLE + "." + COLUMN + " IN ('" + OWN + "')"), checked);
    }

    // ------------------------------------------------------------ The edges

    @Test
    @DisplayName("A run without a logged-in user stays unchecked - the batch has to run")
    void aBatchRunStaysUnchecked() {
        // No SecurityContext: schedule, queue, system run. A batch processes ALL tenants; there is
        // no session tenant to measure it against.
        String sql = "INSERT INTO " + TABLE + " (id, " + COLUMN + ") VALUES (?, ?)";

        assertEquals(sql, guard().check(sql, new Object[]{1, FOREIGN},
                source(COLUMN), TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("Mode ALWAYS does not allow writing without a logged-in user")
    void modeAlwaysWithoutAUser() {
        ForeignTenantException refused = assertThrows(ForeignTenantException.class, () ->
                guard().check("INSERT INTO " + TABLE + " (id, " + COLUMN + ") VALUES (?, ?)",
                        new Object[]{1, OWN}, source(COLUMN),
                        TenantFilterService.Mode.ALWAYS));

        assertEquals(ForeignTenantException.KEY_WITHOUT_USER, refused.getKey());
    }

    @Test
    @DisplayName("A system run (mode OFF) writes for all tenants")
    void aSystemRunWritesEverywhere() {
        logIn();

        String sql = "INSERT INTO " + TABLE + " (id, " + COLUMN + ") VALUES (?, ?)";
        assertEquals(sql, guard().check(sql, new Object[]{1, FOREIGN},
                source(COLUMN), TenantFilterService.Mode.OFF));
    }

    @Test
    @DisplayName("An ADMIN is not restricted")
    void adminIsNotRestricted() {
        signInAs("administrator", Set.of("ADMIN"), null);

        String sql = "UPDATE " + TABLE + " SET amount = ? WHERE id = ?";
        assertEquals(sql, guard().check(sql, new Object[]{100, 1},
                source(COLUMN), TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("Logged in without a tenant means not allowed to write")
    void loggedInWithoutTenantMayNotWrite() {
        signInAs("newcomer", Set.of("USER"), null);

        assertThrows(NoTenantException.class, () ->
                guard().check("INSERT INTO " + TABLE + " (id, " + COLUMN + ") VALUES (?, ?)",
                        new Object[]{1, OWN}, source(COLUMN),
                        TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("A source without a tenant column: refused to a restricted user unless declared tenant-free")
    void aSourceWithoutATenantColumn() {
        logIn();

        String sql = "INSERT INTO " + TABLE + " (id) VALUES (?)";
        assertThrows(ForeignTenantException.class, () -> guard().check(sql, new Object[]{1},
                source(null), TenantFilterService.Mode.AUTOMATIC));
        var free = source(null);
        free.setTenantKeyKind(TenantFilterService.TENANT_FREE);
        assertEquals(sql, guard().check(sql, new Object[]{1}, free, TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("A reading statement is none of the write guard's business")
    void aReadingStatementIsLeftUnchanged() {
        logIn();

        String sql = "SELECT id FROM " + TABLE;
        assertEquals(sql, guard().check(sql, new Object[0],
                source(COLUMN), TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("What cannot be checked is rejected instead of waved through")
    void whatCannotBeCheckedIsRejected() {
        logIn();

        // INSERT ... SELECT: which tenant arrives here is only decided by the database.
        ForeignTenantException refused = assertThrows(ForeignTenantException.class, () ->
                guard().check("INSERT INTO " + TABLE + " (id, " + COLUMN + ")"
                                + " SELECT id, " + COLUMN + " FROM source_old",
                        new Object[0], source(COLUMN), TenantFilterService.Mode.AUTOMATIC));

        assertEquals(ForeignTenantException.KEY_NOT_VERIFIABLE, refused.getKey());
    }

    @Test
    @DisplayName("The statement kind is recognised from the text, not from the node setting")
    void theKindIsRecognisedFromTheText() {
        // "Reserve a number" appears in flows as mode=read, but is an
        // UPDATE ... RETURNING. Whoever decides by the setting sends it through
        // the read filter.
        assertTrue(TenantWriteGuard.isWriting(
                "UPDATE counter SET value = value + 1 WHERE name = ? RETURNING value - 1 AS taken"));
        assertTrue(TenantWriteGuard.isWriting("  -- comment\n INSERT INTO t (a) VALUES (1)"));
        assertEquals(TenantWriteGuard.StatementKind.READ,
                TenantWriteGuard.kindOf("WITH x AS (SELECT 1) SELECT * FROM x"));
        assertEquals(TenantWriteGuard.StatementKind.READ,
                TenantWriteGuard.kindOf("SELECT 1"));
    }

    // ---------------------------------------------------------------- Helpers

    private TenantWriteGuard guard() {
        return new TenantWriteGuard(
                new TenantContextService(userStore(), tenantStore()),
                new SQLQueryModifier(),
                tableCatalogue());
    }

    /** Says, for the invented tables, which one carries the tenant column. */
    private TenantBindingResolver tableCatalogue() {
        return new TenantBindingResolver(null) {
            @Override
            public Boolean hasColumn(DataSource source, String table, String column) {
                if (!COLUMN.equalsIgnoreCase(column)) return Boolean.FALSE;
                return !NO_TENANT.equalsIgnoreCase(table);
            }
        };
    }

    private DataSource source(String tenantColumn) {
        DataSource ds = new DataSource();
        ds.setId(1L);
        ds.setName("business-data");
        ds.setSourceType(DataSourceType.DATABASE);
        ds.setTenantColumn(tenantColumn);
        return ds;
    }

    private void logIn() {
        signInAs("clerk", Set.of("USER"), tenant(70L, "North", OWN));
    }

    private void signInAs(String name, Set<String> roles, Tenant tenant) {
        List<SimpleGrantedAuthority> permissions = roles.stream()
                .map(r -> new SimpleGrantedAuthority("ROLE_" + r))
                .toList();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(name, "n/a", permissions));

        User u = new User();
        u.setUsername(name);
        u.setRoles(new HashSet<>(roles));
        u.setGroups(new HashSet<Group>());
        u.setAssignedTenant(tenant);
        this.signedIn = u;
    }

    private static Tenant tenant(long id, String name, String dataId) {
        Tenant t = new Tenant(name, null);
        t.setId(id);
        t.setExternalKey(dataId);
        return t;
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
                        ? List.of(tenant(70L, "North", OWN),
                                  tenant(71L, "South", FOREIGN))
                        : standard(m.getReturnType()));
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}

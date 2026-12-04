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
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * What the tenant condition can point at in the first place. The data source says which column
 * carries the tenant - but not which of its tables has it.
 */
class TenantTargetTest {

    private static final String COLUMN = "tenant_no";
    private static final String QUERY = "SELECT id FROM operation ORDER BY id";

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

    @Test
    @DisplayName("A table with a tenant column gets the condition")
    void filteredWhenTheColumnExists() {
        assertTrue(filter(true).apply(QUERY, source(), TenantFilterService.Mode.AUTOMATIC)
                .contains("operation." + COLUMN + " IN ('1042')"));
    }

    @Test
    @DisplayName("A table without a tenant column (and no rule) is refused to a restricted user")
    void unfilteredWithoutTheColumn() {
        org.junit.jupiter.api.Assertions.assertThrows(UnresolvedTenantBindingException.class,
                () -> filter(false).apply(QUERY, source(), TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("When the catalogue says nothing, the condition is appended as before")
    void anUnknownTableStillGetsTheCondition() {
        assertTrue(filter(null).apply(QUERY, source(), TenantFilterService.Mode.AUTOMATIC)
                .contains(COLUMN + " IN ('1042')"));
    }

    @Test
    @DisplayName("A table only inside a subquery gets the condition there; a query without any table is refused")
    void withoutATableTheQueryIsRefused() {
        // The subquery leak, turned into a test: the table inside the scalar subquery is filtered itself.
        String query = "SELECT COALESCE((SELECT id FROM users WHERE name = ? LIMIT 1), 1) AS id";

        assertNull(new SQLQueryModifier().target(query),
                "nothing to hang the condition on at the top level - that part was always true");
        String filtered = filter(true).apply(query, source(), TenantFilterService.Mode.AUTOMATIC);
        assertTrue(filtered.contains("(SELECT * FROM users AS capisco_ts_1 WHERE capisco_ts_1." + COLUMN
                + " IN ('1042')) users"), filtered);

        UnfilterableQueryException refused = assertThrows(UnfilterableQueryException.class,
                () -> filter(true).apply("SELECT 1 AS id", source(), TenantFilterService.Mode.AUTOMATIC),
                "a query we cannot filter must not be answered for a restricted caller");
        assertTrue(refused.getMessage().contains("top level"),
                "the message has to say what to change, not just that it failed");
    }

    @Test
    @DisplayName("ClickHouse FINAL / ARRAY JOIN after the table are no alias")
    void clickHouseWordsAfterTheTableAreNoAlias() {
        SQLQueryModifier modifier = new SQLQueryModifier();
        assertEquals("demo.reports.", modifier.target("SELECT x FROM demo.reports FINAL WHERE a = 1").prefix());
        assertEquals("demo.orders.", modifier.target("SELECT kv.1 FROM demo.orders ARRAY JOIN JSONExtractKeysAndValues(k, 'String') AS kv").prefix());
        assertEquals("r.", modifier.target("SELECT x FROM demo.reports AS r FINAL WHERE a = 1").prefix());
    }

    @Test
    @DisplayName("A subquery in the FROM: the target is its alias, not a table")
    void aSubqueryAsTheTarget() {
        SQLQueryModifier.TenantTarget target = new SQLQueryModifier()
                .target("SELECT * FROM ( SELECT id FROM operation ) t ORDER BY id");

        assertNull(target.table(), "the catalogue does not know which columns a subquery returns");
        assertEquals("t.", target.prefix());
    }

    // ---------------------------------------------------------------- Helpers

    private TenantFilterService filter(Boolean columnPresent) {
        TenantBindingResolver client = new TenantBindingResolver(null) {
            @Override
            public Boolean hasColumn(DataSource source, String table, String column) {
                return columnPresent;
            }
        };
        return new TenantFilterService(
                new TenantContextService(userStore(), tenantStore()),
                new SQLQueryModifier(), client);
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
        t.setExternalKey("1042");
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

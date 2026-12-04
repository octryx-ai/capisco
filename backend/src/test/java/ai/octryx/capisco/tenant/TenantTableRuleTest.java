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

/** Three situations, three answers - and the fourth is the absence of a setting. */
class TenantTableRuleTest {

    private static final String COLUMN = "tenant_no";
    private static final String COMMENTS = "SELECT text FROM comment k ORDER BY k.id";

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

    // ------------------------------------------------ Situation 1: no tenant

    @Test
    @DisplayName("Case 1: stored as tenant-free, so unchanged")
    void withoutATenantBindingItStaysUnfiltered() {
        TenantTableRule rule = rule("comment", TenantBindingKind.NO_TENANT);

        assertEquals(COMMENTS, filter(false, rule)
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("Case 1 applies in mode ALWAYS as well - assessed is assessed")
    void withoutATenantBindingItRunsEvenInAlways() {
        // The difference from the unclarified table: here somebody looked and decided.
        TenantTableRule rule = rule("comment", TenantBindingKind.NO_TENANT);

        assertEquals(COMMENTS, filter(false, rule)
                .apply(COMMENTS, source(), TenantFilterService.Mode.ALWAYS));
    }

    // ------------------------------------------------ Situation 2: over the join

    @Test
    @DisplayName("Case 2: the condition runs over the parent record")
    void theParentRowCarriesTheCondition() {
        String result = filter(false, parentRule())
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(result.contains("EXISTS (SELECT 1 FROM operation tenantref_"), result);
        assertTrue(result.contains("tenantref_.id = k.operation_id"), result);
        assertTrue(result.contains("tenantref_." + COLUMN + " IN ('1042')"), result);
    }

    @Test
    @DisplayName("Case 2 is NOT built as a JOIN - a join multiplies rows")
    void theParentRowIsASemiJoinNotAJoin() {
        // A JOIN onto a counterpart without a unique key returns the same row
        // several times. One comment would become three, and wrong numbers are
        // worse here than a missing row.
        String result = filter(false, parentRule())
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC);

        assertFalse(result.toUpperCase().contains(" JOIN "),
                "The generated condition must not introduce a join: " + result);
        assertTrue(result.startsWith("SELECT text FROM comment k"), result);
    }

    @Test
    @DisplayName("Case 2: the additional condition on the parent record is taken along")
    void extraConditionOnParentRecord() {
        TenantTableRule rule = parentRule();
        rule.setParentFilterColumn("kind");
        rule.setParentFilterValue("Operation");

        String result = filter(false, rule)
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(result.contains("tenantref_.kind = 'Operation'"), result);
    }

    @Test
    @DisplayName("Case 2: the parent record may carry a different column and key kind")
    void parentRowWithItsOwnColumnAndKeyKind() {
        // The same tenants, different numbers: the parent record carries the value of a tenant
        // property here, not the data id.
        TenantTableRule rule = parentRule();
        rule.setParentTenantColumn("site_code");
        rule.setParentKeyKind(TenantKeyKind.PROPERTY_NAME);
        rule.setParentKeyProperty(TenantKeyProperties.PARTNER_ID);

        String result = filter(false, rule)
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(result.contains("tenantref_.site_code IN ('2050')"), result);
        assertFalse(result.contains("1042"), "the data id does not belong here: " + result);
    }

    @Test
    @DisplayName("Case 2: the condition lands before ORDER BY")
    void theParentConditionComesBeforeTheOrderBy() {
        String result = filter(false, parentRule())
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(result.indexOf("EXISTS") < result.indexOf("ORDER BY"), result);
    }

    @Test
    @DisplayName("Case 2: an existing WHERE is extended, not replaced")
    void theParentConditionExtendsTheWhere() {
        String query = "SELECT text FROM comment k WHERE k.deleted = 0";

        String result = filter(false, parentRule())
                .apply(query, source(), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(result.contains("k.deleted = 0"), result);
        assertTrue(result.contains("EXISTS"), result);
    }

    @Test
    @DisplayName("Case 2 without a logged-in user and ALWAYS: the parent path returns nothing")
    void theParentPathReturnsNothingWithoutAUser() {
        SecurityContextHolder.clearContext();

        String result = filter(false, parentRule())
                .apply(COMMENTS, source(), TenantFilterService.Mode.ALWAYS);

        // Here too, no condition on a column the table does not even have - but
        // the parent path with an empty set.
        assertTrue(result.contains("tenantref_." + COLUMN + " IN (NULL)"), result);
        assertFalse(result.contains("k." + COLUMN), result);
    }

    // ------------------------------------------------ Situation 3: undetermined

    @Test
    @DisplayName("Case 3 in mode AUTOMATIC: refused to a restricted user, runs through without a user")
    void unresolvedRunsThrough() {
        // Fail closed: "nobody judged this table" must not mean "a user of one tenant reads all of
        // it".
        assertThrows(UnresolvedTenantBindingException.class, () -> filter(false)
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC));
        // A run without any user (schedule, queue) keeps processing all tenants.
        SecurityContextHolder.clearContext();
        assertEquals(COMMENTS, filter(false)
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("Case 3 is reported, so that it becomes a work list")
    void unresolvedIsReported() {
        TenantBindingResolver client = client(false);
        assertThrows(UnresolvedTenantBindingException.class,
                () -> filterWith(client).apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC));

        assertEquals(COLUMN, client.unresolvedTables(1L).get("comment"));
    }

    @Test
    @DisplayName("Case 3 in mode ALWAYS: abort instead of silently letting it through")
    void unresolvedAbortsInAlways() {
        assertThrows(UnresolvedTenantBindingException.class, () -> filter(false)
                .apply(COMMENTS, source(), TenantFilterService.Mode.ALWAYS));
    }

    @Test
    @DisplayName("Half a parent rule counts as unresolved, not as a free pass")
    void aHalfParentRuleIsUnresolved() {
        TenantTableRule rule = rule("comment", TenantBindingKind.PARENT_ROW);
        rule.setLocalColumn("operation_id");        // parent table missing

        assertThrows(UnresolvedTenantBindingException.class, () -> filter(false, rule)
                .apply(COMMENTS, source(), TenantFilterService.Mode.ALWAYS));
    }

    // ------------------------------------------------ Situation 0: own column

    @Test
    @DisplayName("A rule OWN_COLUMN may name a different column than the source does")
    void anOwnColumnOverridesTheSource() {
        TenantTableRule rule = rule("comment", TenantBindingKind.OWN_COLUMN);
        rule.setLocalColumn("site_code");

        String result = filter(false, rule)
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(result.contains("k.site_code IN ('1042')"), result);
    }

    @Test
    @DisplayName("The rule beats the catalogue - assessed is stronger than guessed")
    void theRuleBeatsTheCatalog() {
        // The catalogue reports the column as present, the rule still says
        // "hangs off the parent record". Whoever looked wins.
        String result = filter(true, parentRule())
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(result.contains("EXISTS"), result);
        assertFalse(result.contains("k." + COLUMN + " IN"), result);
    }

    // ------------------------------------------------ Guard

    @Test
    @DisplayName("An identifier from the rule that is none aborts loudly")
    void identifiersFromTheRuleAreValidated() {
        // The rule comes from a form and ends up in the statement text.
        TenantTableRule rule = parentRule();
        rule.setParentTable("operation WHERE 1=1 --");

        assertThrows(IllegalStateException.class, () -> filter(false, rule)
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC));
    }

    @Test
    @DisplayName("The value of the additional condition is escaped, not substituted")
    void theExtraConditionsValueIsEscaped() {
        TenantTableRule rule = parentRule();
        rule.setParentFilterColumn("kind");
        rule.setParentFilterValue("O'Brien");

        String result = filter(false, rule)
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC);

        assertTrue(result.contains("tenantref_.kind = 'O''Brien'"), result);
    }

    @Test
    @DisplayName("Without a rule set everything stays as before")
    void unchangedWithoutARuleSet() {
        // The fallback for lean callers: no rule set, so the catalogue alone
        // decides - the behaviour without rules.
        TenantBindingResolver withoutRules = new TenantBindingResolver(null) {
            @Override
            public Boolean hasColumn(DataSource q, String table, String column) {
                return true;
            }
        };

        assertTrue(filterWith(withoutRules)
                .apply(COMMENTS, source(), TenantFilterService.Mode.AUTOMATIC)
                .contains("k." + COLUMN + " IN ('1042')"));
    }

    // ---------------------------------------------------------------- Helpers

    private TenantFilterService filter(Boolean catalog, TenantTableRule... rules) {
        return filterWith(client(catalog, rules));
    }

    private TenantFilterService filterWith(TenantBindingResolver client) {
        return new TenantFilterService(
                new TenantContextService(userStore(), tenantStore(), TenantKeyProperties.defined()),
                new SQLQueryModifier(), client);
    }

    /** TenantBindingResolver with a fixed catalogue result and the given rules. */
    private TenantBindingResolver client(Boolean catalog, TenantTableRule... rules) {
        return new TenantBindingResolver(null, ruleStore(rules)) {
            @Override
            public Boolean hasColumn(DataSource q, String table, String column) {
                return catalog;
            }
        };
    }

    private static TenantTableRule rule(String table, TenantBindingKind bindingKind) {
        TenantTableRule r = new TenantTableRule();
        r.setId(1L);
        r.setDatasourceId(1L);
        r.setTableName(table);
        r.setBindingKind(bindingKind);
        return r;
    }

    /** A comment knows its tenant through the operation it hangs off. */
    private static TenantTableRule parentRule() {
        TenantTableRule r = rule("comment", TenantBindingKind.PARENT_ROW);
        r.setLocalColumn("operation_id");
        r.setParentTable("operation");
        r.setParentKeyColumn("id");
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
        t.setExternalKey("1042");
        t.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "2050");
        return t;
    }

    private TenantTableRuleRepository ruleStore(TenantTableRule... rules) {
        List<TenantTableRule> all = new ArrayList<>(List.of(rules));
        return (TenantTableRuleRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{TenantTableRuleRepository.class},
                (p, m, a) -> "findByDatasourceIdOrderByTableNameAsc".equals(m.getName())
                        ? all : standard(m.getReturnType()));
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

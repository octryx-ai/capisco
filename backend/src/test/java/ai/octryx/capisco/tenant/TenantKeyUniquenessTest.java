package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Two tenants with the same value of a property that serves as tenant key would each read the
 * other's rows.
 */
class TenantKeyUniquenessTest {

    private final List<Tenant> tenants = new ArrayList<>();
    private final List<DataSource> sources = new ArrayList<>();
    private final List<TenantTableRule> rules = new ArrayList<>();

    @SuppressWarnings("unchecked")
    private <T> T store(Class<T> type, Map<String, java.util.function.Function<Object[], Object>> answers) {
        return (T) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{type}, (p, m, a) -> {
            var answer = answers.get(m.getName());
            if (answer != null) return answer.apply(a);
            if (m.getReturnType() == Optional.class) return Optional.empty();
            if (Collection.class.isAssignableFrom(m.getReturnType())) return List.of();
            if (m.getReturnType() == boolean.class) return false;
            return null;
        });
    }

    private TenantKeyUniqueness uniqueness() {
        return new TenantKeyUniqueness(
                store(TenantRepository.class, Map.of("findAll", a -> new ArrayList<>(tenants))),
                TenantKeyProperties.defined(),
                store(DataSourceRepository.class, Map.of("findAll", a -> new ArrayList<>(sources))),
                store(TenantTableRuleRepository.class, Map.of("findAll", a -> new ArrayList<>(rules))));
    }

    private Tenant tenant(long id, String name, String partnerId) {
        Tenant t = new Tenant(name, null);
        t.setId(id);
        if (partnerId != null) t.getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, partnerId);
        tenants.add(t);
        return t;
    }

    private static Tenant incoming(String partnerId) {
        Tenant t = new Tenant("incoming", null);
        Map<Long, String> values = new HashMap<>();
        values.put(TenantKeyProperties.PARTNER_ID_PROPERTY, partnerId);
        t.setPropertyValues(values);
        return t;
    }

    private void sourceKeyedByPartnerId() {
        DataSource ds = new DataSource();
        ds.setId(1L);
        ds.setTenantKeyKind(TenantKeyKind.PROPERTY_NAME);
        ds.setTenantKeyProperty(TenantKeyProperties.PARTNER_ID);
        sources.add(ds);
    }

    @Test
    @DisplayName("Saving a key value another tenant holds is refused - also as a new tenant, also with spaces")
    void duplicateValueOfAKeyPropertyIsRefused() {
        sourceKeyedByPartnerId();
        tenant(1L, "Alpha", "101");
        Tenant beta = tenant(2L, "Beta", "102");

        var e = assertThrows(TenantKeyInUseException.class, () -> uniqueness().checkTenantValues(incoming(" 101"), beta));
        assertEquals("tenant.duplicatePropertyKey", e.getKey());
        assertEquals("101", e.getValue());
        assertEquals("Alpha", e.getOtherTenant());
        assertEquals(TenantKeyProperties.PARTNER_ID, e.getProperty());
        assertThrows(TenantKeyInUseException.class, () -> uniqueness().checkTenantValues(incoming("101"), null));
        assertDoesNotThrow(() -> uniqueness().checkTenantValues(incoming("103"), beta));
        assertDoesNotThrow(() -> uniqueness().checkTenantValues(incoming(""), beta), "an empty value is no key");
    }

    @Test
    @DisplayName("A rule keyed by the property protects it the same way")
    void ruleKeyedByThePropertyCounts() {
        TenantTableRule rule = new TenantTableRule();
        rule.setParentKeyKind(TenantKeyKind.PROPERTY_NAME);
        rule.setParentKeyProperty(TenantKeyProperties.PARTNER_ID);
        rules.add(rule);
        tenant(1L, "Alpha", "101");
        assertThrows(TenantKeyInUseException.class, () -> uniqueness().checkTenantValues(incoming("101"), null));
    }

    @Test
    @DisplayName("Properties nobody uses as tenant key may share values")
    void unusedPropertiesMayShareValues() {
        tenant(1L, "Alpha", "101");
        assertDoesNotThrow(() -> uniqueness().checkTenantValues(incoming("101"), null));
    }

    @Test
    @DisplayName("A tenant already in a shared state keeps its unchanged value (it can still be renamed)")
    void unchangedValueMayStay() {
        sourceKeyedByPartnerId();
        tenant(1L, "Alpha", "101");
        Tenant beta = tenant(2L, "Beta", "101");
        assertDoesNotThrow(() -> uniqueness().checkTenantValues(incoming("101"), beta));
    }

    @Test
    @DisplayName("Switching a source or rule to a property with shared values is refused")
    void switchingToANonUniquePropertyIsRefused() {
        tenant(1L, "Alpha", "101");
        tenant(2L, "Beta", "101");
        var e = assertThrows(IllegalArgumentException.class,
                () -> uniqueness().requireUniqueValues(TenantKeyProperties.PARTNER_ID));
        assertTrue(e.getMessage().contains("'101'") && e.getMessage().contains("Alpha") && e.getMessage().contains("Beta"),
                e.getMessage());
        tenants.get(1).getPropertyValues().put(TenantKeyProperties.PARTNER_ID_PROPERTY, "102");
        assertDoesNotThrow(() -> uniqueness().requireUniqueValues(TenantKeyProperties.PARTNER_ID));
    }

    @Test
    @DisplayName("TenantService refuses the duplicate on update")
    void tenantServiceRefusesTheDuplicate() {
        sourceKeyedByPartnerId();
        tenant(1L, "Alpha", "101");
        Tenant beta = tenant(2L, "Beta", "102");
        TenantRepository repo = store(TenantRepository.class, Map.of(
                "findAll", a -> new ArrayList<>(tenants),
                "findById", a -> tenants.stream().filter(t -> t.getId().equals(a[0])).findFirst(),
                "findByNameAndIdNot", a -> Optional.empty(),
                "save", a -> a[0]));
        TenantService service = new TenantService(repo, TenantKeyProperties.defined(), null, null);
        service.setKeyUniqueness(uniqueness());
        Tenant details = incoming("101");
        details.setName("Beta");
        assertThrows(TenantKeyInUseException.class, () -> service.updateTenant(beta.getId(), details));
        assertEquals("102", beta.getPropertyValues().get(TenantKeyProperties.PARTNER_ID_PROPERTY), "nothing was written");
    }

    @Test
    @DisplayName("shared() finds values held by several tenants, trimmed, ignoring empty ones")
    void sharedValues() {
        tenant(1L, "Alpha", "101");
        tenant(2L, "Beta", "101 ");
        tenant(3L, "Gamma", "");
        tenant(4L, "Delta", "");
        tenant(5L, "Epsilon", "105");
        assertEquals(Map.of("101", List.of("Alpha", "Beta")),
                TenantKeyUniqueness.shared(tenants, TenantKeyProperties.PARTNER_ID_PROPERTY));
    }
}

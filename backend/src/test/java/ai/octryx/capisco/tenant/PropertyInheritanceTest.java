package ai.octryx.capisco.tenant;

import ai.octryx.capisco.tenant.PropertyInheritance.Resolved;
import ai.octryx.capisco.tenant.PropertyInheritance.Row;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** What a tenant holds once its parents are taken into account. */
@DisplayName("property inheritance")
class PropertyInheritanceTest {

    private static final long CURRENCY = 1;
    private static final long COUNTRIES = 2;
    private static final long UNIT = 3;

    /** Root -> Acme (holds both) -> Acme Retail (own countries, empty) -> a child below it. */
    private static Map<Long, Row> tree() {
        Map<Long, Row> byId = new LinkedHashMap<>();
        byId.put(1L, new Row(1, "Root", null, Map.of()));
        byId.put(10L, new Row(10, "Acme", 1L, Map.of(CURRENCY, "840", COUNTRIES, "[\"840\"]")));
        byId.put(11L, new Row(11, "Acme Retail", 10L, Map.of(COUNTRIES, "[]")));
        byId.put(12L, new Row(12, "Acme Retail sub", 11L, Map.of()));
        return byId;
    }

    @Test
    @DisplayName("an own value wins and says it is the tenant's own")
    void ownValue() {
        Resolved countries = PropertyInheritance.resolve(11L, tree()).get(COUNTRIES);

        assertEquals("[]", countries.value());
        assertEquals(11L, countries.fromId());
        assertTrue(countries.own());
    }

    @Test
    @DisplayName("a missing value comes from the parent, and names it")
    void inheritedValue() {
        Resolved currency = PropertyInheritance.resolve(11L, tree()).get(CURRENCY);

        assertEquals("840", currency.value());
        assertEquals("Acme", currency.fromName());
        assertFalse(currency.own());
    }

    /**
     * The case the whole distinction exists for: Acme Retail holds an empty list,
     * so its child must not reach past it to Acme's countries.
     */
    @Test
    @DisplayName("an empty value is inherited as empty and hides what stands above it")
    void emptyStopsTheWalk() {
        Resolved countries = PropertyInheritance.resolve(12L, tree()).get(COUNTRIES);

        assertEquals("[]", countries.value());
        assertEquals(11L, countries.fromId());
        assertFalse(countries.own());
    }

    @Test
    @DisplayName("a property nobody in the chain holds stays absent - that is unset")
    void unsetStaysAbsent() {
        assertNull(PropertyInheritance.resolve(12L, tree()).get(UNIT));
    }

    @Test
    @DisplayName("a value two levels up is still found")
    void reachesThroughTheChain() {
        assertEquals("840", PropertyInheritance.resolve(12L, tree()).get(CURRENCY).value());
    }

    @Test
    @DisplayName("an unknown tenant, a broken chain and a cycle answer instead of hanging")
    void brokenTrees() {
        assertTrue(PropertyInheritance.resolve(999L, tree()).isEmpty());

        Map<Long, Row> orphan = Map.of(5L, new Row(5, "Orphan", 404L, Map.of(CURRENCY, "124")));
        assertEquals("124", PropertyInheritance.resolve(5L, orphan).get(CURRENCY).value());

        Map<Long, Row> cycle = Map.of(
                6L, new Row(6, "A", 7L, Map.of(CURRENCY, "840")),
                7L, new Row(7, "B", 6L, Map.of(COUNTRIES, "[]")));
        assertEquals(2, PropertyInheritance.resolve(6L, cycle).size());
    }
}

package ai.octryx.capisco.appbuilder.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** Every save goes through this check: a layout the viewer cannot render must never be stored. */
class PageLayoutValidatorTest {

    @Test
    @DisplayName("A normal layout with unknown keys passes")
    void validLayoutPasses() {
        String layout = """
            {"settings":{"title":"T"},"queries":[{"name":"q1","sql":"SELECT 1"}],"custom":{"kept":true},
             "containers":[{"id":"c1","type":"container","components":[{"id":"a","type":"text"},
               {"id":"tabs","type":"card","components":[{"id":"b","type":"aggrid"}]}]}]}""";
        assertEquals(java.util.List.of(), PageLayoutValidator.problems(layout));
    }

    @Test
    @DisplayName("Broken structure is named precisely")
    void brokenStructureIsRejected() {
        assertFalse(PageLayoutValidator.problems("not json").isEmpty());
        assertFalse(PageLayoutValidator.problems("[]").isEmpty());
        assertTrue(PageLayoutValidator.problems("{}").get(0).contains("containers"));
        var p = PageLayoutValidator.problems("""
            {"queries":[{"name":"q"},{"name":"q"},{}],"settings":[],
             "containers":[{"components":[{"id":"x","type":"text"},{"id":"x"},{"type":"text"}]}]}""");
        String all = String.join("\n", p);
        assertTrue(all.contains("Container 0 has no id"), all);
        assertTrue(all.contains("\"x\" is used 2 times"), all);
        assertTrue(all.contains("Component x in container 0 has no type"), all);
        assertTrue(all.contains("has no id"), all);
        assertTrue(all.contains("query name \"q\" is used 2 times"), all);
        assertTrue(all.contains("Query 2 has no name"), all);
        assertTrue(all.contains("settings"), all);
    }
}

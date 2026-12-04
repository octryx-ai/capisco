package ai.octryx.capisco.application.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** Where an application opens without a maintained start path: the first entry of its (role-filtered) menu. */
class ApplicationStartPathTest {

    private static Map<String, Object> section(String title, Object... children) {
        return Map.of("title", title, "type", "section", "children", List.of(children));
    }

    private static Map<String, Object> item(String title, String path) {
        return Map.of("title", title, "type", "item", "path", path);
    }

    @Test
    @DisplayName("A section carries no path - the first entry underneath it is the entry point")
    void takesTheFirstItemBelowTheFirstSection() {
        List<Map<String, Object>> menu = List.of(
                section("Components",
                        item("Basic Components", "/component-playground/basic-components"),
                        item("Layout Components", "/component-playground/layout-components")));

        assertEquals("/component-playground/basic-components", ApplicationService.firstMenuPath(menu));
    }

    @Test
    @DisplayName("Order decides, not nesting depth")
    void keepsTheOrderOfTheMenu() {
        List<Map<String, Object>> menu = List.of(
                section("Empty section"),
                section("Second", item("Second page", "/app/second")),
                section("Third", item("Third page", "/app/third")));

        assertEquals("/app/second", ApplicationService.firstMenuPath(menu));
    }

    @Test
    @DisplayName("An entry switched invisible is not an entry point")
    void skipsInvisibleEntries() {
        List<Map<String, Object>> menu = List.of(
                Map.of("title", "Hidden", "type", "item", "path", "/app/hidden", "visible", false),
                item("Visible", "/app/visible"));

        assertEquals("/app/visible", ApplicationService.firstMenuPath(menu));
    }

    @Test
    @DisplayName("A link that leads outside is not a landing page inside the application")
    void skipsExternalEntries() {
        List<Map<String, Object>> menu = List.of(
                Map.of("title", "Handbook", "type", "item",
                        "path", "https://example.invalid/handbook", "external", true),
                item("Overview", "/app/overview"));

        assertEquals("/app/overview", ApplicationService.firstMenuPath(menu));
    }

    @Test
    @DisplayName("\"/\" is exactly the no-op this is meant to prevent")
    void neverReturnsTheStartPageItself() {
        List<Map<String, Object>> menu = List.of(item("Home", "/"), item("Overview", "/app/overview"));

        assertEquals("/app/overview", ApplicationService.firstMenuPath(menu));
    }

    @Test
    @DisplayName("Nothing to open stays nothing - no invented target")
    void reportsNothingWhenTheMenuLeadsNowhere() {
        assertNull(ApplicationService.firstMenuPath(null));
        assertNull(ApplicationService.firstMenuPath(List.of()));
        assertNull(ApplicationService.firstMenuPath(List.of(section("Empty"))));
    }
}

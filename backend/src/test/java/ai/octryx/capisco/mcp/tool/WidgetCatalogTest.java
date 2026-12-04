package ai.octryx.capisco.mcp.tool;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The build merges the per-widget catalog sources into the classpath resource WidgetTools serves. */
class WidgetCatalogTest {

    @Test
    @DisplayName("The merged widget catalog is on the classpath with every widget, layout and queries")
    void mergedCatalogIsComplete() {
        JsonNode catalog = new WidgetTools().catalog();
        assertTrue(catalog.path("layout").isObject());
        assertTrue(catalog.path("queries").isObject());
        JsonNode widgets = catalog.path("widgets");
        assertTrue(widgets.size() > 50, "expected every widget, got " + widgets.size());
        Set<String> types = new HashSet<>();
        for (JsonNode w : widgets) {
            assertTrue(types.add(w.path("type").asText()), "widget listed twice: " + w.path("type"));
            assertFalse(w.path("purpose").asText().isBlank(), "purpose missing: " + w.path("type"));
            assertTrue(w.path("properties").isArray());
        }
        assertTrue(types.contains("aggrid"));
    }
}

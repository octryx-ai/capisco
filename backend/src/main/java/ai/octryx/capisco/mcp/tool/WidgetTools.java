package ai.octryx.capisco.mcp.tool;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.mcp.tool.McpToolFactory.*;

/** The widget catalog of this version (generated from the frontend modules at build time). */
@Configuration
public class WidgetTools {

    private volatile JsonNode catalog;

    JsonNode catalog() {
        if (catalog == null) {
            try (InputStream in = new ClassPathResource("appbuilder/widget-catalog.json").getInputStream()) {
                catalog = JSON.readTree(in);
            } catch (Exception e) {
                throw new IllegalStateException("This Capisco version has no widget catalog.");
            }
        }
        return catalog;
    }

    @Bean McpTool listWidgets() {
        return read("list_widgets", "List widgets", "Every widget type of this version with its category and purpose - pick the "
                        + "right one, then read its details with describe_widget. Also returns how layouts and page queries work.",
                schema(props("category", str("Optional category filter"))),
                a -> {
                    String cat = optText(a, "category");
                    List<Map<String, Object>> out = new ArrayList<>();
                    for (JsonNode w : catalog().path("widgets")) {
                        if (cat != null && !cat.equalsIgnoreCase(w.path("category").asText())) continue;
                        out.add(Map.of("type", w.path("type").asText(), "label", w.path("label").asText(),
                                "category", w.path("category").asText(), "purpose", w.path("purpose").asText()));
                    }
                    Map<String, Object> r = new LinkedHashMap<>();
                    r.put("widgets", out);
                    r.put("layout", plain(catalog().path("layout")));
                    r.put("queries", plain(catalog().path("queries")));
                    return r;
                });
    }

    @Bean McpTool describeWidget() {
        return read("describe_widget", "Describe a widget", "One widget type in full: purpose, every property with type, default "
                        + "and allowed values, which query columns it needs, events it sends and receives, a minimal and a full "
                        + "example, and known pitfalls. Use it before adding or changing a widget.",
                schema(props("type", str("Widget type, e.g. aggrid")), "type"),
                a -> {
                    String type = text(a, "type");
                    for (JsonNode w : catalog().path("widgets")) if (type.equals(w.path("type").asText())) return plain(w);
                    throw new IllegalArgumentException("No widget type \"" + type + "\" - see list_widgets.");
                });
    }
}

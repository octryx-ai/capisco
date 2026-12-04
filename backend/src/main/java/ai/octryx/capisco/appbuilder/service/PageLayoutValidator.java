package ai.octryx.capisco.appbuilder.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Minimal structure of every saved layout: containers and components with ids, components with a type, unique ids and
 * query names. Unknown keys are kept; content rules belong to the page check.
 */
public final class PageLayoutValidator {
    public static final int MAX_BYTES = 5_000_000;
    private static final ObjectMapper JSON = new ObjectMapper();

    private PageLayoutValidator() { }

    /** The problems of a layout; empty means it may be saved. */
    public static List<String> problems(String layoutJson) {
        List<String> out = new ArrayList<>();
        if (layoutJson == null || layoutJson.isBlank()) return List.of("The layout is empty.");
        if (layoutJson.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) out.add("The layout is larger than 5 MB.");
        JsonNode doc;
        try {
            doc = JSON.readTree(layoutJson);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            return List.of("The layout is not valid JSON: " + e.getOriginalMessage());
        }
        if (doc == null || !doc.isObject()) return List.of("The layout must be a JSON object.");
        JsonNode containers = doc.get("containers");
        if (containers == null || !containers.isArray()) {
            out.add("The layout needs a list \"containers\".");
        } else {
            Map<String, Integer> ids = new HashMap<>();
            for (int i = 0; i < containers.size(); i++) {
                JsonNode c = containers.get(i);
                if (!c.isObject()) { out.add("Container " + i + " is not an object."); continue; }
                String id = text(c, "id");
                if (id == null) out.add("Container " + i + " has no id.");
                components(c.get("components"), "container " + (id != null ? id : i), ids, out);
            }
            ids.forEach((id, n) -> { if (n > 1) out.add("The component id \"" + id + "\" is used " + n + " times."); });
        }
        JsonNode queries = doc.get("queries");
        if (queries != null && !queries.isNull()) {
            if (!queries.isArray()) {
                out.add("\"queries\" must be a list.");
            } else {
                Map<String, Integer> names = new HashMap<>();
                for (int i = 0; i < queries.size(); i++) {
                    String name = queries.get(i).isObject() ? text(queries.get(i), "name") : null;
                    if (name == null) out.add("Query " + i + " has no name.");
                    else names.merge(name, 1, Integer::sum);
                }
                names.forEach((name, n) -> { if (n > 1) out.add("The query name \"" + name + "\" is used " + n + " times."); });
            }
        }
        JsonNode settings = doc.get("settings");
        if (settings != null && !settings.isNull() && !settings.isObject()) out.add("\"settings\" must be an object.");
        return out;
    }

    private static void components(JsonNode list, String where, Map<String, Integer> ids, List<String> out) {
        if (list == null || list.isNull()) return;
        if (!list.isArray()) { out.add("The components of " + where + " are not a list."); return; }
        for (JsonNode c : list) {
            if (!c.isObject()) { out.add("A component of " + where + " is not an object."); continue; }
            String id = text(c, "id");
            if (id == null) out.add("A component of " + where + " has no id.");
            else ids.merge(id, 1, Integer::sum);
            if (text(c, "type") == null) out.add("Component " + (id != null ? id : "?") + " in " + where + " has no type.");
            components(c.get("components"), where + "/" + (id != null ? id : "?"), ids, out);
        }
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node.get(field);
        return v != null && v.isTextual() && !v.asText().isBlank() ? v.asText() : null;
    }
}

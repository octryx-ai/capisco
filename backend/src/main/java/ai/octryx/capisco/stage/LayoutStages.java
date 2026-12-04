package ai.octryx.capisco.stage;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;
import java.util.function.Predicate;

/**
 * Removes from a published layout what is marked for other stages (StageService) by a {@code stages} field on a query,
 * container, section tab entry or component's {@code properties}. Removed parts reach neither the browser nor the
 * registered statements, which read the same stripped layout.
 */
public final class LayoutStages {

    private static final ObjectMapper JSON = new ObjectMapper();

    private LayoutStages() {
    }

    public static JsonNode strip(JsonNode layout, Predicate<String> allows) {
        if (layout == null || !layout.isObject()) {
            return layout;
        }
        ObjectNode copy = layout.deepCopy();
        if (copy.path("queries").isArray()) {
            removeIf((ArrayNode) copy.path("queries"), q -> !allows.test(marker(q)));
        }
        if (copy.path("containers").isArray()) {
            containers((ArrayNode) copy.path("containers"), allows);
        }
        return copy;
    }

    private static void containers(ArrayNode list, Predicate<String> allows) {
        removeIf(list, c -> !allows.test(marker(c)));
        for (JsonNode c : list) {
            if (!(c instanceof ObjectNode container)) {
                continue;
            }
            Set<String> hiddenTabs = tabs(container, allows);
            if (container.path("components").isArray()) {
                ArrayNode components = (ArrayNode) container.path("components");
                removeIf(components, comp -> !allows.test(marker(comp))
                        || hiddenTabs.contains(comp.path("properties").path("sectionTab").asText(comp.path("sectionTab").asText(""))));
                for (JsonNode comp : components) {
                    // a component may hold containers of its own (drawers, nested layouts)
                    if (comp.path("containers").isArray()) {
                        containers((ArrayNode) comp.path("containers"), allows);
                    }
                }
            }
            if (container.path("containers").isArray()) {
                containers((ArrayNode) container.path("containers"), allows);
            }
        }
    }

    /** Drops the container's section tabs of other stages; returns their ids (their components go too). */
    private static Set<String> tabs(ObjectNode container, Predicate<String> allows) {
        Set<String> hidden = new HashSet<>();
        JsonNode raw = container.get("sectionTabs");
        if (raw == null || !raw.isTextual() || raw.asText().isBlank()) {
            return hidden;
        }
        try {
            JsonNode tabs = JSON.readTree(raw.asText());
            if (!tabs.isArray()) {
                return hidden;
            }
            ArrayNode kept = JSON.createArrayNode();
            for (JsonNode tab : tabs) {
                if (allows.test(tab.path("stages").asText(null))) {
                    kept.add(tab);
                } else {
                    hidden.add(tab.path("id").asText(""));
                }
            }
            if (!hidden.isEmpty()) {
                container.put("sectionTabs", JSON.writeValueAsString(kept));
                if (hidden.contains(container.path("defaultSectionTab").asText("")) && !kept.isEmpty()) {
                    container.put("defaultSectionTab", kept.get(0).path("id").asText());
                }
            }
        } catch (Exception e) {
            // a broken tab list stays as it is; it is no stage marker
        }
        return hidden;
    }

    /** A list of stage names ("non-prod", "non-prod,prod") - not, say, a funnel's steps, which it keeps in its own "stages". */
    private static final java.util.regex.Pattern STAGE_LIST =
            java.util.regex.Pattern.compile("\\s*[A-Za-z0-9_-]+(\\s*,\\s*[A-Za-z0-9_-]+)*\\s*");

    /**
     * The marker of a query, container or component: its own field, or the component's property appStages. A component's
     * property "stages" counts only when it is a stage list: the funnel widget names its steps "stages", and reading
     * those as a marker would remove every funnel from the published pages.
     */
    static String marker(JsonNode node) {
        if (node.hasNonNull("stages")) {
            return node.get("stages").asText();
        }
        JsonNode props = node.path("properties");
        if (props.hasNonNull("appStages")) {
            return props.get("appStages").asText();
        }
        String legacy = props.hasNonNull("stages") ? props.get("stages").asText() : null;
        return legacy != null && STAGE_LIST.matcher(legacy).matches() ? legacy : null;
    }

    private static void removeIf(ArrayNode list, Predicate<JsonNode> drop) {
        for (Iterator<JsonNode> it = list.elements(); it.hasNext(); ) {
            if (drop.test(it.next())) {
                it.remove();
            }
        }
    }
}

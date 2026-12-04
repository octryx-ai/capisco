package ai.octryx.capisco.i18n.sync;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Finds the display texts of an App Builder page layout - every text someone typed into the builder: titles, headings,
 * labels, column and axis titles, empty texts, placeholders, help texts, options, form fields and buttons, notices,
 * tabs. One general rule instead of a list per component: a setting with one of the {@link #TEXT_KEYS} names is a text;
 * settings that hold JSON ({@link #JSON_KEYS}: field lists, column configs, options, form schemas, ...) are read and
 * the same rule applies inside.
 */
public final class LayoutTexts {

    /** One text and where it stands, e.g. "case-decision.fields.2.label". */
    public record Found(String location, String text) { }

    static final Set<String> TEXT_KEYS = Set.of("content", "label", "title", "text", "emptyText", "placeholder", "helpText",
            "description", "submitLabel", "disclosureTitle", "sourceNotice", "xAxisLabel", "yAxisLabel", "applyLabel",
            "tooltip", "defaultText", "summaryTitle", "scopeNotice", "confirmationMessage", "successText", "closeLabel",
            "subtitle", "heading", "caption", "buttonLabel", "noDataText", "singlePointNotice", "detail", "workflowLabel");

    static final Set<String> JSON_KEYS = Set.of("fields", "columnConfigs", "filters", "signals", "roles", "sectionTabs",
            "schema", "seriesLabels", "options", "mapping", "buttons", "subActions", "mainAction", "tabs", "items",
            "primaryNavigation", "steps");

    /** Components whose content is not a text. */
    static final Set<String> CODE_CONTENT = Set.of("html", "codeviewer", "customwidget", "iframe", "jsonviewer", "image",
            "document", "script");

    /** seriesLabels / mapping: the values are texts, the keys are field names or codes. */
    static final Set<String> VALUE_MAPS = Set.of("seriesLabels");

    private static final Pattern LETTER = Pattern.compile("\\p{L}");
    private static final Pattern BINDING = Pattern.compile("\\{\\{|\\$\\{");

    private final ObjectMapper mapper;

    public LayoutTexts(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    public List<Found> of(String layoutJson) {
        List<Found> found = new ArrayList<>();
        try {
            walk(mapper.readTree(layoutJson), "", null, false, found);
        } catch (Exception unreadable) {
            // A layout that is not JSON has no texts to register; saving it is the page's business.
        }
        return found;
    }

    /**
     * The location of a text, readable and stable: the id of the component (or container) it belongs to, then the
     * setting, and inside lists the item's own identity (field name, option value, id) instead of its position - so
     * reordering a list does not move a translation to another item. "properties" is left out (it says nothing).
     */
    private void walk(JsonNode node, String path, String componentType, boolean inComponentList, List<Found> found) {
        if (node == null) return;
        if (node.isArray()) {
            for (int i = 0; i < node.size(); i++) walk(node.get(i), join(path, segment(node.get(i), i)), componentType, false, found);
            return;
        }
        if (!node.isObject()) return;
        // What stands in a components/containers list is a widget (or container); a container is also recognised by its
        // components. Form fields carry id and type as well - they are items of a list, not widgets.
        boolean component = node.path("id").isTextual() && (inComponentList || node.has("components"));
        String type = component && node.path("type").isTextual() ? node.path("type").asText() : componentType;
        String here = component ? safe(node.path("id").asText()) : path;
        for (Iterator<Map.Entry<String, JsonNode>> it = node.fields(); it.hasNext(); ) {
            Map.Entry<String, JsonNode> e = it.next();
            String key = e.getKey();
            JsonNode value = e.getValue();
            if ("components".equals(key) || "containers".equals(key)) {
                // Components carry their own id - their texts are located by it, not by the list they sit in.
                if (value.isArray()) value.forEach(child -> walk(child, here, type, true, found));
                continue;
            }
            String at = "properties".equals(key) ? here : join(here, safe(key));
            if (value.isTextual()) {
                String text = value.asText();
                if (JSON_KEYS.contains(key) && looksLikeJson(text)) {
                    try {
                        JsonNode inner = mapper.readTree(text);
                        if (VALUE_MAPS.contains(key) && inner.isObject()) {
                            inner.fields().forEachRemaining(v -> add(join(at, safe(v.getKey())), v.getValue().asText(""), found));
                        } else {
                            walk(inner, at, type, false, found);
                        }
                    } catch (Exception notJson) { /* a plain value */ }
                } else if (TEXT_KEYS.contains(key) && !("content".equals(key) && type != null && CODE_CONTENT.contains(type))) {
                    add(at, text, found);
                }
            } else if (value.isContainerNode()) {
                walk(value, at, type, false, found);
            }
        }
    }

    /** The identity of a list item: its id, field, value, key or name - its position only when it has none. */
    static String segment(JsonNode item, int index) {
        if (item != null && item.isObject()) {
            for (String id : List.of("id", "field", "value", "key", "name")) {
                JsonNode v = item.get(id);
                if (v != null && (v.isTextual() || v.isNumber()) && !v.asText().isBlank()) return safe(v.asText());
            }
        }
        return String.valueOf(index);
    }

    private static String join(String a, String b) {
        return a == null || a.isEmpty() ? b : a + "." + b;
    }

    /** Dots separate the levels of a location - inside one level they become "_". */
    static String safe(String part) {
        return part.strip().replaceAll("[^A-Za-z0-9_-]", "_");
    }

    private static boolean looksLikeJson(String text) {
        String t = text.strip();
        return t.startsWith("{") || t.startsWith("[");
    }

    private static void add(String location, String text, List<Found> found) {
        String t = text == null ? "" : text.strip();
        if (t.isEmpty() || t.startsWith("t:") || !LETTER.matcher(t).find() || BINDING.matcher(t).find() || t.length() > 2000) return;
        found.add(new Found(location, t));
    }
}

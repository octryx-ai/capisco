package ai.octryx.capisco.assistant;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

/** What the model may learn about a page: a bounded outline of containers, widgets and named queries. */
final class AssistantPageOutline {

    private AssistantPageOutline() {
    }

    /** Ids, types, labels and text content of the widgets; never scripts, actions, raw queries or credentials. */
    static Object of(JsonNode layout) {
        var containers = new ArrayList<Map<String, Object>>();
        for (var c : layout.path("containers")) {
            var widgets = new ArrayList<Map<String, Object>>();
            for (var w : c.path("components")) {
                var item = new LinkedHashMap<String, Object>();
                item.put("id", w.path("id").asText());
                item.put("type", w.path("type").asText());
                for (String key : List.of("label", "title", "queryName", "valueField"))
                    if (w.path("properties").has(key))
                        item.put(
                                key,
                                w.path("properties")
                                        .path(key)
                                        .asText()
                                        .substring(
                                                0,
                                                Math.min(
                                                        300,
                                                        w.path("properties")
                                                                .path(key)
                                                                .asText()
                                                                .length())));
                // Do not send scripts, actions, hidden raw query text, credentials, or arbitrary
                // properties.
                if ("text".equals(w.path("type").asText()))
                    item.put(
                            "content",
                            w.path("content")
                                    .asText()
                                    .substring(
                                            0,
                                            Math.min(1000, w.path("content").asText().length())));
                widgets.add(item);
            }
            containers.add(
                    Map.of(
                            "id",
                            c.path("id").asText(),
                            "layout",
                            c.path("layoutType").asText(),
                            "components",
                            widgets));
        }
        var named = new ArrayList<Map<String, Object>>();
        for (var q : layout.path("queries")) {
            var fields = new TreeSet<String>();
            var matcher =
                    java.util.regex.Pattern.compile("(?i)\\bAS\\s+\"?([A-Za-z_][A-Za-z0-9_]*)")
                            .matcher(q.path("sql").asText());
            while (matcher.find()) fields.add(matcher.group(1));
            named.add(
                    Map.of(
                            "name",
                            q.path("name").asText(),
                            "datasetId",
                            q.path("datasetId").asText(),
                            "kind",
                            q.path("kind").asText("sql"),
                            "projectedAliases",
                            fields));
        }
        return Map.of("containers", containers, "queries", named);
    }

    /** Whether a layout (or a JSON text inside it) points at the dataset by id or name. */
    static boolean references(JsonNode node, long id) {
        return references(node, id, "");
    }

    static boolean references(JsonNode node, long id, String name) {
        if (node.isObject()) {
            if (node.path("dataset").asLong(-1) == id
                    || node.path("datasetId").asLong(-1) == id
                    || !name.isBlank()
                            && (name.equals(node.path("dataset").asText())
                                    || name.equals(node.path("datasetId").asText()))) return true;
            for (var it = node.elements(); it.hasNext(); )
                if (references(it.next(), id, name)) return true;
        } else if (node.isArray()) {
            for (var child : node) if (references(child, id, name)) return true;
        } else if (node.isTextual() && node.asText().startsWith("{")) {
            try {
                return references(AssistantJson.read(node.asText()), id, name);
            } catch (IllegalArgumentException ignored) {
            }
        }
        return false;
    }
}

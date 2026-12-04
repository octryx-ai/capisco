package ai.octryx.capisco.mcp.tool;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.mcp.tool.McpToolFactory.JSON;

/** Reads and changes page layouts for the page tools: outline, update operations, started workflows. */
final class PageLayoutOps {

    private PageLayoutOps() {
    }

    /** Containers, components and queries of a layout, without their properties. */
    static Map<String, Object> outline(JsonNode layout) {
        List<Map<String, Object>> containers = new ArrayList<>();
        for (JsonNode c : layout.path("containers")) {
            List<Map<String, Object>> comps = new ArrayList<>();
            components(c.path("components"), comps);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", c.path("id").asText());
            m.put("layoutType", c.path("layoutType").asText(""));
            if (c.hasNonNull("sectionTabs")) m.put("sectionTabs", c.get("sectionTabs").asText());
            m.put("components", comps);
            containers.add(m);
        }
        List<Map<String, Object>> queries = new ArrayList<>();
        for (JsonNode q : layout.path("queries")) {
            queries.add(Map.of("name", q.path("name").asText(), "kind", q.path("kind").asText("sql"),
                    "datasetId", q.path("datasetId").asText(""), "runOnLoad", q.path("runOnLoad").asBoolean(true)));
        }
        return Map.of("containers", containers, "queries", queries);
    }

    private static void components(JsonNode list, List<Map<String, Object>> out) {
        for (JsonNode c : list) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", c.path("id").asText());
            m.put("type", c.path("type").asText());
            if (c.hasNonNull("content") && !c.get("content").asText().isBlank()) m.put("content", c.get("content").asText());
            for (String k : List.of("column", "columnSpan", "columnRow")) if (c.has(k)) m.put(k, c.get(k).asInt());
            JsonNode p = c.path("properties");
            for (String k : List.of("queryName", "sectionTab", "visibleWhen", "listenTo")) if (p.hasNonNull(k)) m.put(k, p.get(k).asText());
            out.add(m);
            if (c.path("components").isArray()) {
                List<Map<String, Object>> nested = new ArrayList<>();
                components(c.get("components"), nested);
                m.put("components", nested);
            }
        }
    }

    /** Finds a component anywhere in the layout: {parent array, index}. */
    private static Object[] findComponent(JsonNode layout, String id) {
        for (JsonNode c : layout.path("containers")) {
            Object[] hit = findIn((ArrayNode) (c.path("components").isArray() ? c.get("components") : JSON.createArrayNode()), id);
            if (hit != null) return hit;
        }
        return null;
    }

    private static Object[] findIn(ArrayNode list, String id) {
        for (int i = 0; i < list.size(); i++) {
            JsonNode c = list.get(i);
            if (id.equals(c.path("id").asText())) return new Object[]{list, i};
            if (c.path("components").isArray()) {
                Object[] hit = findIn((ArrayNode) c.get("components"), id);
                if (hit != null) return hit;
            }
        }
        return null;
    }

    private static ObjectNode container(JsonNode layout, String id) {
        for (JsonNode c : layout.path("containers")) if (id.equals(c.path("id").asText())) return (ObjectNode) c;
        throw new IllegalArgumentException("No container \"" + id + "\" on this page.");
    }

    private static void merge(ObjectNode target, JsonNode changes) {
        Iterator<Map.Entry<String, JsonNode>> it = changes.fields();
        while (it.hasNext()) {
            var e = it.next();
            if (e.getValue().isNull()) target.remove(e.getKey());
            else target.set(e.getKey(), e.getValue());
        }
    }

    /** Applies the operations of update_page to a layout. */
    static void apply(ObjectNode layout, JsonNode ops) {
        if (!ops.isArray() || ops.isEmpty()) throw new IllegalArgumentException("operations must be a non-empty list.");
        for (JsonNode op : ops) {
            String kind = op.path("op").asText();
            switch (kind) {
                case "add_component" -> {
                    ObjectNode c = container(layout, op.path("containerId").asText());
                    JsonNode comp = op.path("component");
                    if (!comp.isObject()) throw new IllegalArgumentException("add_component needs a component object.");
                    if (findComponent(layout, comp.path("id").asText()) != null) {
                        throw new IllegalArgumentException("The component id \"" + comp.path("id").asText() + "\" is already used.");
                    }
                    if (!c.path("components").isArray()) c.set("components", JSON.createArrayNode());
                    ((ArrayNode) c.get("components")).add(comp);
                }
                case "update_component" -> {
                    Object[] hit = findComponent(layout, op.path("componentId").asText());
                    if (hit == null) throw new IllegalArgumentException("No component \"" + op.path("componentId").asText() + "\".");
                    ObjectNode comp = (ObjectNode) ((ArrayNode) hit[0]).get((int) hit[1]);
                    if (op.path("set").isObject()) merge(comp, op.get("set"));
                    if (op.path("setProperties").isObject()) {
                        if (!comp.path("properties").isObject()) comp.set("properties", JSON.createObjectNode());
                        merge((ObjectNode) comp.get("properties"), op.get("setProperties"));
                    }
                }
                case "remove_component" -> {
                    Object[] hit = findComponent(layout, op.path("componentId").asText());
                    if (hit == null) throw new IllegalArgumentException("No component \"" + op.path("componentId").asText() + "\".");
                    ((ArrayNode) hit[0]).remove((int) hit[1]);
                }
                case "add_container" -> {
                    JsonNode c = op.path("container");
                    if (!c.isObject() || c.path("id").asText().isBlank()) throw new IllegalArgumentException("add_container needs a container with an id.");
                    ArrayNode cs = (ArrayNode) layout.withArray("containers");
                    int at = op.has("index") ? Math.max(0, Math.min(cs.size(), op.get("index").asInt())) : cs.size();
                    cs.insert(at, c);
                }
                case "update_container" -> merge(container(layout, op.path("containerId").asText()), op.path("set"));
                case "remove_container" -> {
                    ArrayNode cs = (ArrayNode) layout.withArray("containers");
                    for (int i = 0; i < cs.size(); i++) if (op.path("containerId").asText().equals(cs.get(i).path("id").asText())) { cs.remove(i); break; }
                }
                case "upsert_query" -> {
                    JsonNode q = op.path("query");
                    String name = q.path("name").asText();
                    if (name.isBlank()) throw new IllegalArgumentException("upsert_query needs a query with a name.");
                    ArrayNode qs = (ArrayNode) layout.withArray("queries");
                    boolean replaced = false;
                    for (int i = 0; i < qs.size(); i++) if (name.equals(qs.get(i).path("name").asText())) { qs.set(i, q); replaced = true; }
                    if (!replaced) qs.add(q);
                }
                case "remove_query" -> {
                    ArrayNode qs = (ArrayNode) layout.withArray("queries");
                    for (int i = qs.size() - 1; i >= 0; i--) if (op.path("name").asText().equals(qs.get(i).path("name").asText())) qs.remove(i);
                }
                case "set_settings" -> {
                    if (!layout.path("settings").isObject()) layout.set("settings", JSON.createObjectNode());
                    merge((ObjectNode) layout.get("settings"), op.path("settings"));
                }
                default -> throw new IllegalArgumentException("Unknown operation \"" + kind + "\".");
            }
        }
    }

    /** Workflow names the layout starts (button mainAction, runWorkflow events, forms, grid action buttons). */
    static java.util.Set<String> workflowNames(JsonNode layout) {
        java.util.Set<String> names = new java.util.TreeSet<>();
        collect(layout, names);
        return names;
    }

    private static void collect(JsonNode n, java.util.Set<String> names) {
        if (n == null) return;
        if (n.isTextual()) {
            String t = n.asText().trim();
            if (t.startsWith("{") || t.startsWith("[")) {   // properties stored as JSON strings
                try { collect(JSON.readTree(t), names); } catch (Exception ignored) { /* plain text */ }
            }
            return;
        }
        if (n.isObject()) {
            for (String k : List.of("workflowName", "workflow")) {
                JsonNode v = n.get(k);
                if (v != null && v.isTextual() && !v.asText().isBlank() && !v.asText().contains("{{")) names.add(v.asText().trim());
            }
            n.elements().forEachRemaining(c -> collect(c, names));
        } else if (n.isArray()) {
            n.elements().forEachRemaining(c -> collect(c, names));
        }
    }
}

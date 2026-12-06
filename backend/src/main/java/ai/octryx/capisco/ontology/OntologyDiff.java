package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.OntologyModel;
import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

/** What changed between two versions, element by element: added, removed, or changed with the fields that differ. */
public final class OntologyDiff {

    public record Change(String kind, String key, String name, String change, List<String> fields) { }

    private static final Map<String, String> LISTS = new LinkedHashMap<>();

    static {
        LISTS.put("objectTypes", "type");
        LISTS.put("relations", "relation");
        LISTS.put("timeEvents", "timeEvent");
        LISTS.put("taxonomies", "taxonomy");
        LISTS.put("specializations", "specialization");
    }

    private OntologyDiff() {
    }

    public static List<Change> between(OntologyModel from, OntologyModel to) {
        JsonNode a = OntologyJson.mapper().valueToTree(from);
        JsonNode b = OntologyJson.mapper().valueToTree(to);
        List<Change> out = new ArrayList<>();
        LISTS.forEach((list, kind) -> {
            Map<String, JsonNode> before = byKey(a.path(list));
            Map<String, JsonNode> after = byKey(b.path(list));
            after.forEach((key, node) -> {
                JsonNode old = before.get(key);
                if (old == null) out.add(new Change(kind, key, name(node), "added", List.of()));
                else if (!old.equals(node)) out.add(new Change(kind, key, name(node), "changed", fields(old, node)));
            });
            before.forEach((key, node) -> {
                if (!after.containsKey(key)) out.add(new Change(kind, key, name(node), "removed", List.of()));
            });
        });
        return out;
    }

    private static Map<String, JsonNode> byKey(JsonNode list) {
        Map<String, JsonNode> out = new LinkedHashMap<>();
        list.forEach(n -> out.put(n.path("key").asText(), n));
        return out;
    }

    private static String name(JsonNode node) {
        if (node.hasNonNull("name")) return node.get("name").asText();
        if (node.hasNonNull("forwardName")) return node.get("forwardName").asText();
        if (node.hasNonNull("subType")) return node.get("subType").asText() + " is a " + node.path("superType").asText();
        return node.path("key").asText();
    }

    private static List<String> fields(JsonNode a, JsonNode b) {
        TreeSet<String> names = new TreeSet<>();
        for (Iterator<String> it = a.fieldNames(); it.hasNext(); ) names.add(it.next());
        for (Iterator<String> it = b.fieldNames(); it.hasNext(); ) names.add(it.next());
        names.remove("provenance");
        return names.stream().filter(f -> !a.path(f).equals(b.path(f))).toList();
    }
}

package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * One tile of the layout: a node with a {@code type} and a {@code properties} object, nested to any depth below
 * {@code containers}.
 *
 * @param id   the tile's id, or its path when it has none
 * @param path where it sits, e.g. {@code containers[0].components[2]} - unique within one layout
 */
record Tile(JsonNode node, JsonNode props, String id, String type, String path) {

    /** A property of the tile ({@code properties.<key>}), or null. */
    JsonNode prop(String key) {
        return props.get(key);
    }

    /** What stands in front of the message in the report: the tile title, else the id. */
    String name() {
        String content = Js.text(node.get("content"));
        return content != null ? content : id;
    }

    /** The tile's data source - both spellings occur, see pageCheck.ts {@code sourceOf}. */
    String dataset() {
        return Js.text(node.get("dataset"), prop("dataset"));
    }

    /** All tiles of a layout, in document order. */
    static List<Tile> of(JsonNode layout) {
        List<Tile> found = new ArrayList<>();
        walk(Js.get(layout, "containers"), "containers", found);
        return found;
    }

    private static void walk(JsonNode node, String path, List<Tile> found) {
        if (node == null) return;
        if (node.isArray()) {
            for (int i = 0; i < node.size(); i++) walk(node.get(i), path + "[" + i + "]", found);
            return;
        }
        if (!node.isObject()) return;
        String type = Js.text(node.get("type"));
        if (type != null && Js.isObject(node.get("properties"))) {
            String id = Js.text(node.get("id"));
            found.add(new Tile(node, node.get("properties"), id != null ? id : path, type, path));
        }
        for (Map.Entry<String, JsonNode> e : Js.entries(node)) {
            if (Js.isContainer(e.getValue())) walk(e.getValue(), path + "." + e.getKey(), found);
        }
    }
}

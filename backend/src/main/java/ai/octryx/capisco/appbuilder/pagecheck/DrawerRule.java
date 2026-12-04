package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * A row action, event handler or form that opens or closes a drawer which is not a drawer container of this page
 * ({@code drawerMissing}); such a click silently does nothing. Ids written as a binding ({@code {{...}}}) are decided
 * at run time and left alone.
 */
final class DrawerRule {

    private DrawerRule() {
    }

    private static final Set<String> DRAWER_ACTIONS = Set.of("showDrawer", "closeDrawer");

    static void check(CheckInput in, List<Finding> out) {
        Set<String> drawers = new HashSet<>();
        JsonNode containers = Js.get(in.layout(), "containers");
        if (containers != null && containers.isArray()) {
            for (JsonNode c : containers) {
                if (!Js.isObject(c) || !"drawer".equals(Js.text(c.get("presentation")))) continue;
                String id = Js.text(c.get("id"));
                if (id != null) drawers.add(id);
            }
        }
        for (Tile k : in.tiles()) {
            for (String id : new LinkedHashSet<>(references(k))) {
                if (drawers.contains(id)) continue;
                out.add(Finding.forTile("drawerMissing", Finding.ERROR, "noDrawer:" + k.path() + ":" + id,
                        "pageCheck.static.drawerMissing", Finding.values("tile", k.name(), "drawer", id), k));
            }
        }
    }

    private static List<String> references(Tile k) {
        List<String> refs = new ArrayList<>();
        JsonNode rowActions = Js.asData(k.prop("rowActions"));
        if (rowActions != null && rowActions.isArray()) {
            for (JsonNode action : rowActions) {
                String id = Js.isObject(action) ? Js.text(action.get("drawerId")) : null;
                if (id != null) refs.add(id);
            }
        }
        JsonNode events = k.node().get("events");
        for (Map.Entry<String, JsonNode> e : Js.entries(events)) {
            JsonNode handlers = e.getValue();
            if (handlers == null || !handlers.isArray()) continue;
            for (JsonNode handler : handlers) {
                if (!Js.isObject(handler)) continue;
                String action = Js.text(handler.get("actionType"));
                if (action == null || !DRAWER_ACTIONS.contains(action)) continue;
                JsonNode config = handler.get("config");
                String id = Js.isObject(config) ? Js.text(config.get("drawerId")) : null;
                if (id != null) refs.add(id);
            }
        }
        if ("formbuilder".equals(k.type())) {
            JsonNode schema = Js.asData(k.prop("schema"));
            String id = Js.isObject(schema) ? Js.text(schema.get("closeDrawerOnSuccess")) : null;
            if (id != null && !"true".equals(id)) refs.add(id);
        }
        refs.removeIf(id -> id.contains("{{"));
        return refs;
    }
}

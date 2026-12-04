package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * {@code eventWithoutSender}: a tile listening for a row selection that nobody on its page sends - a card with a
 * heading and an empty body, no error, no red tile.
 *
 * <p>Two cases are left alone explicitly, otherwise half the application is reported: detail tiles with a query of
 * their own (they fetch their row via the address), and custom names, which a form ({@code exposeAsVariable}) or a
 * {@code setVariable} action can fill.
 */
final class SelectionRule {

    private SelectionRule() {
    }

    /** Tiles that set the selected row on a selection (window.capiscoSelectedRow). */
    private static final Set<String> SELECTION_SENDERS = Set.of("aggrid", "tree", "graph", "list", "dynamictabs");

    /** The name a tile listens for when it names none of its own. */
    private static final String SELECTION_DEFAULT = "capiscoSelectedRow";

    /**
     * The fields whose placeholders the runtime fills from the selected ROW - deliberately narrow: the content table
     * uses the same notation in its format templates for values it substitutes itself.
     */
    private static final List<String> FROM_ROW = List.of("html", "entityValue");

    /** Prefixes that do NOT come from the row selection. */
    private static final List<String> NOT_FROM_ROW = List.of("param.", "user.", "filter.", "input.");

    private static boolean fromRow(List<String> names) {
        for (String n : names) {
            String small = Js.lower(Js.trim(n));
            if (NOT_FROM_ROW.stream().noneMatch(small::startsWith)) return true;
        }
        return false;
    }

    /** Does the tile need a selected row? With a query of its own, that query's placeholders decide alone. */
    private static boolean needsRow(Tile k) {
        String ownSource = Js.text(k.prop("dataset"), k.node().get("dataset"));
        String ownQuery = Js.text(k.prop("detailQuery"), k.prop("query"));
        if (ownSource != null && ownQuery != null) return fromRow(QueryTextRules.placeholderNames(ownQuery));

        String content = Js.text(k.node().get("content"));
        List<String> names = new ArrayList<>(QueryTextRules.placeholderNames(content != null ? content : ""));
        for (String field : FROM_ROW) {
            String value = Js.text(k.prop(field));
            if (value != null) names.addAll(QueryTextRules.placeholderNames(value));
        }
        return fromRow(names);
    }

    static void check(CheckInput in, List<Finding> out) {
        boolean selectionSent = in.tiles().stream().anyMatch(k -> SELECTION_SENDERS.contains(k.type()));

        // Names set on this page other than by the row selection.
        Set<String> ownNames = new HashSet<>();
        for (Tile k : in.tiles()) {
            JsonNode schema = Js.asData(k.prop("schema"));
            String exposed = Js.isObject(schema) ? Js.text(schema.get("exposeAsVariable")) : null;
            if (exposed != null) ownNames.add(exposed);
            JsonNode events = k.node().get("events");
            if (!Js.isObject(events)) continue;
            for (Map.Entry<String, JsonNode> e : Js.entries(events)) {
                if (!e.getValue().isArray()) continue;
                for (JsonNode entry : e.getValue()) {
                    JsonNode config = Js.get(entry, "config");
                    String variable = Js.isObject(config) ? Js.text(config.get("variableName")) : null;
                    if (variable != null) ownNames.add(variable);
                }
            }
        }

        for (Tile k : in.tiles()) {
            // A tile that sends data itself does not listen to itself.
            if (SELECTION_SENDERS.contains(k.type()) || !needsRow(k)) continue;
            String listenTo = Js.text(k.prop("listenTo"));
            String source = listenTo != null ? listenTo : SELECTION_DEFAULT;
            if (source.equals(SELECTION_DEFAULT) ? selectionSent : ownNames.contains(source)) continue;

            out.add(Finding.forTile("eventWithoutSender", Finding.HINT, "noSender:" + k.path(),
                    "pageCheck.static.eventWithoutSender", Finding.values("tile", k.name(), "event", source), k));
        }
    }
}

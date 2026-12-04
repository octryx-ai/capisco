package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Every query stored in a layout, from the known places ({@link #LOCATIONS}) plus a deep scan for further {@code
 * ...query}/{@code ...sql} keys with statement-like content. A missed spot would let the check report green where it
 * checked nothing.
 */
final class PageQueries {

    private PageQueries() {
    }

    /**
     * One query of the page.
     *
     * @param key       unique within one run - the path inside the document
     * @param label     what appears in the report, e.g. "grid-1 (aggrid) · query"
     * @param queryName the name of a named page query ({@code layout.queries[]}), else null
     */
    record FoundQuery(String key, String label, String rawSql, String componentId, String componentType,
                      String queryName) {
    }

    /** properties keys the runtime sends off as a query; {@code true} = only when the text looks like a statement. */
    private static final Map<String, Boolean> LOCATIONS = orderedLocations();

    private static Map<String, Boolean> orderedLocations() {
        Map<String, Boolean> m = new java.util.LinkedHashMap<>();
        m.put("query", false);
        m.put("detailQuery", false);
        // For select fields optionsQuery holds the NAME of a page query, which queries[] has already collected.
        m.put("optionsQuery", true);
        return m;
    }

    private static final Pattern STATEMENT =
            Pattern.compile("^" + Js.WS + "*(SELECT|WITH|MATCH|UNWIND)\\b", Pattern.CASE_INSENSITIVE);

    /** Keys that could hold a query at all (deep scan). */
    private static final Pattern SUSPICIOUS = Pattern.compile("(query|sql)\\z", Pattern.CASE_INSENSITIVE);

    private record Owner(String componentId, String componentType) {
        static final Owner NONE = new Owner(null, null);
    }

    static List<FoundQuery> of(JsonNode layout) {
        List<FoundQuery> found = new ArrayList<>();
        if (!Js.isObject(layout)) return found;

        // Named queries: defined once, used by any number of tiles via their name.
        JsonNode queries = layout.get("queries");
        if (queries != null && queries.isArray()) {
            for (int i = 0; i < queries.size(); i++) {
                JsonNode entry = queries.get(i);
                if (!Js.isObject(entry)) continue;
                String sql = Js.text(entry.get("sql"));
                if (sql == null) continue;
                String name = Js.text(entry.get("name"));
                boolean cypher = "cypher".equals(Js.text(entry.get("kind")));
                String label = (name != null ? name : "#" + i) + " (" + (cypher ? "Cypher" : "SQL") + ")";
                found.add(new FoundQuery("queries[" + i + "].sql", label, sql, null, null, name));
            }
        }

        walk(layout.get("containers"), "containers", Owner.NONE, new HashSet<>(), found);
        return found;
    }

    private static void walk(JsonNode node, String path, Owner owner, Set<String> taken, List<FoundQuery> found) {
        if (node == null) return;
        if (node.isArray()) {
            for (int i = 0; i < node.size(); i++) walk(node.get(i), path + "[" + i + "]", owner, taken, found);
            return;
        }
        if (!node.isObject()) return;

        // A tile is recognised by its type - from here on its id applies to everything below it.
        Owner own = owner;
        String type = Js.text(node.get("type"));
        if (type != null && (Js.isObject(node.get("properties")) || node.has("dataset"))) {
            String id = Js.text(node.get("id"));
            own = new Owner(id != null ? id : owner.componentId(), type);
        }

        JsonNode props = node.get("properties");
        if (Js.isObject(props)) {
            for (Map.Entry<String, Boolean> location : LOCATIONS.entrySet()) {
                String sql = Js.text(props.get(location.getKey()));
                String subPath = path + ".properties." + location.getKey();
                taken.add(subPath);
                if (sql == null) continue;
                if (location.getValue() && !STATEMENT.matcher(sql).find()) continue;
                found.add(new FoundQuery(subPath, caption(own, location.getKey()), sql, own.componentId(),
                        own.componentType(), null));
            }
        }

        for (Map.Entry<String, JsonNode> e : Js.entries(node)) {
            String subPath = path + "." + e.getKey();
            // The net underneath: a key LOCATIONS does not know whose content looks like a statement.
            String raw = Js.text(e.getValue());
            if (raw != null && SUSPICIOUS.matcher(e.getKey()).find() && STATEMENT.matcher(raw).find()
                    && !taken.contains(subPath)) {
                taken.add(subPath);
                found.add(new FoundQuery(subPath, caption(own, e.getKey()), raw, own.componentId(),
                        own.componentType(), null));
                continue;
            }
            if (Js.isContainer(e.getValue())) walk(e.getValue(), subPath, own, taken, found);
        }
    }

    private static String caption(Owner owner, String what) {
        if (owner.componentId() == null) return what;
        String tile = owner.componentId() + (owner.componentType() != null ? " (" + owner.componentType() + ")" : "");
        return tile + " · " + what;
    }
}

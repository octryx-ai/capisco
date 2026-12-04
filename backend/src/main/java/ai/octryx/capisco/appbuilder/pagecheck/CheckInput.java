package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Everything the rules read, computed once per run.
 *
 * @param tiles        all tiles, in document order
 * @param queries      every stored query (named page queries first)
 * @param namedQueries name -> statement of the named page queries ({@code ""} when the entry has no SQL, e.g. a
 *                     provider query - it exists, but its columns cannot be read)
 */
record CheckInput(JsonNode layout, List<Tile> tiles, List<PageQueries.FoundQuery> queries,
                  Map<String, String> namedQueries, PageCheckContext context) {

    static CheckInput of(JsonNode layout, PageCheckContext context) {
        Map<String, String> named = new LinkedHashMap<>();
        JsonNode list = layout.get("queries");
        if (list != null && list.isArray()) {
            for (JsonNode entry : list) {
                String name = Js.isObject(entry) ? Js.text(entry.get("name")) : null;
                if (name == null) continue;
                String sql = Js.text(entry.get("sql"));
                named.put(name, sql != null ? sql : "");
            }
        }
        return new CheckInput(layout, Tile.of(layout), PageQueries.of(layout), named, context);
    }

    /**
     * A tile's query - a named page query or its own SQL (only together with a data source). Null when neither:
     * the rules that read the select list then stay silent, because the tile-without-query rule has already spoken.
     */
    String queryOf(Tile tile) {
        String name = Js.text(tile.prop("queryName"));
        if (name != null) {
            String sql = namedQueries.get(name);
            if (sql != null && !sql.isEmpty()) return sql;
        }
        String own = Js.text(tile.prop("query"));
        return tile.dataset() != null && own != null ? own : null;
    }
}

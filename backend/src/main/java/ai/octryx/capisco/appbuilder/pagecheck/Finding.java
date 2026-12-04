package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * One finding of the page check: rule, severity, key, textKey, values, tileId and tileType match the builder's check
 * exactly, and the remaining fields serve readers without the builder (API clients, MCP tools, the publish gate).
 *
 * @param severity "error" (wrong in every environment) or "hint" (can be intentional)
 * @param key      unique within one run - path or tile plus rule
 * @param tileId   the tile the finding is about, if it is about one
 * @param queryName the named page query ({@code layout.queries[]}) the finding is about, if any
 * @param where    for link findings: the column or row label the link hangs on
 * @param path     where in the layout document the finding sits
 * @param message  English, says what to do
 * @param textKey  i18n key of the message ({@code pageCheck.static.*})
 * @param values   the values interpolated into the message
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record Finding(String rule,
                      String severity,
                      String key,
                      String tileId,
                      String tileType,
                      String queryName,
                      String where,
                      String path,
                      String message,
                      String textKey,
                      Map<String, Object> values) {

    public static final String ERROR = "error";
    public static final String HINT = "hint";

    /** Values in insertion order; a small builder so the rules read like their TypeScript originals. */
    static Map<String, Object> values(Object... keyValues) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < keyValues.length; i += 2) m.put((String) keyValues[i], keyValues[i + 1]);
        return Collections.unmodifiableMap(m);
    }

    /** A finding about a tile. */
    static Finding forTile(String rule, String severity, String key, String textKey, Map<String, Object> values,
                           Tile tile) {
        return new Finding(rule, severity, key, tile.id(), tile.type(), null, null, tile.path(),
                Messages.render(textKey, values), textKey, values);
    }

    /** A finding about a link of a tile. */
    static Finding forLink(String rule, String severity, String key, String textKey, Map<String, Object> values,
                           Tile tile, String where) {
        return new Finding(rule, severity, key, tile.id(), tile.type(), null, where, tile.path(),
                Messages.render(textKey, values), textKey, values);
    }

    /** A finding about one stored query. */
    static Finding forQuery(String rule, String severity, String key, String textKey, Map<String, Object> values,
                            PageQueries.FoundQuery query) {
        return new Finding(rule, severity, key, query.componentId(), query.componentType(), query.queryName(), null,
                query.key(), Messages.render(textKey, values), textKey, values);
    }

    /** A finding about the page as a whole, or a place in the document that is no tile. */
    static Finding forPage(String rule, String severity, String key, String textKey, Map<String, Object> values,
                           String path) {
        return new Finding(rule, severity, key, null, null, null, null, path,
                Messages.render(textKey, values), textKey, values);
    }
}

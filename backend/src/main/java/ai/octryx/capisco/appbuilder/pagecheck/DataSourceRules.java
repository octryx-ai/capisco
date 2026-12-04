package ai.octryx.capisco.appbuilder.pagecheck;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Rules for tiles that can never show anything: a data tile without query or data source
 * ({@code tileWithoutQuery}), a text tile with an empty template ({@code tileWithoutContent}).
 */
final class DataSourceRules {

    private DataSourceRules() {
    }

    /**
     * Tiles whose only route to content is a query. Tiles fed by a selected row or fixed properties are deliberately
     * absent.
     */
    private static final Set<String> DATA_TILES = Set.of("chart", "waterfall", "parcoords", "sparkline", "boxplot",
            "scatter", "wordcloud", "heatmap", "radar", "chord", "statetimeline", "treemap", "geomap", "histogram",
            "graph", "tree", "roc", "confusion", "pivot", "sankey", "timeline");

    /** Text tiles and the property holding their template (HtmlComponent renders nothing without it). */
    private static final Map<String, String> CONTENT_TILES = Map.of("html", "html", "delimitedtable", "value");

    static void tileWithoutQuery(CheckInput in, List<Finding> out) {
        for (Tile k : in.tiles()) {
            if (!DATA_TILES.contains(k.type())) continue;
            // A named page query brings its own data source; the tile does not need one.
            String named = Js.text(k.prop("queryName"));
            if (named != null && in.namedQueries().containsKey(named)) continue;

            String source = k.dataset();
            String sql = Js.text(k.prop("query"));
            if (source != null && sql != null) continue;

            String textKey = sql == null && source == null ? "pageCheck.static.tileWithoutQuery"
                    : sql == null ? "pageCheck.static.tileWithoutSql" : "pageCheck.static.tileWithoutDataset";
            out.add(Finding.forTile("tileWithoutQuery", Finding.ERROR, "noQuery:" + k.path(), textKey,
                    Finding.values("tile", k.name(), "type", k.type()), k));
        }
    }

    static void tileWithoutContent(CheckInput in, List<Finding> out) {
        for (Tile k : in.tiles()) {
            String field = CONTENT_TILES.get(k.type());
            if (field == null) continue;
            // Only when the field is carried at all: without it the tile follows the older shape, in which
            // `content` is the content.
            if (!k.props().has(field)) continue;
            if (Js.text(k.prop(field)) != null) continue;
            // A tile that takes its content from a query is not empty.
            if (Js.text(k.prop("detailQuery")) != null || Js.text(k.prop("query")) != null) continue;

            out.add(Finding.forTile("tileWithoutContent", Finding.ERROR, "noContent:" + k.path(),
                    "pageCheck.static.tileWithoutContent", Finding.values("tile", k.name(), "field", field), k));
        }
    }
}

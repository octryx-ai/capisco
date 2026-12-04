package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Rules over a tile's links to other pages: the target does not exist ({@code targetPageMissing}) or was never
 * published ({@code targetPageNotPublished}), or the link passes on a field no query of the page returns
 * ({@code linkFieldMissing} - the target then opens unfiltered, without any error).
 */
final class LinkRules {

    private LinkRules() {
    }

    /**
     * One link.
     *
     * @param params which values of the row the target receives: target parameter -> field
     * @param where  where the link hangs (column or row label)
     */
    private record Link(double pageId, Map<String, String> params, String where) {
    }

    /** All links of a tile: grid link columns, content-table rows, breadcrumb items. */
    private static List<Link> linksOf(Tile k) {
        List<Link> links = new ArrayList<>();

        // Grid: {"<column>": {"pageId": <id>, "params": {...}}}
        JsonNode linkColumns = Js.asData(k.prop("linkColumns"));
        if (Js.isObject(linkColumns)) {
            for (Map.Entry<String, JsonNode> e : Js.entries(linkColumns)) {
                if (!Js.isObject(e.getValue())) continue;
                double target = Js.toNumber(e.getValue().get("pageId"));
                if (!isPage(target)) continue;
                links.add(new Link(target, fields(e.getValue().get("params")), e.getKey()));
            }
        }

        // Content table: rows[].concatenation.link
        JsonNode rows = Js.asData(k.prop("rows"));
        if (rows != null && rows.isArray()) {
            for (JsonNode row : rows) {
                if (!Js.isObject(row)) continue;
                JsonNode concatenation = Js.get(row, "concatenation");
                JsonNode link = Js.isObject(concatenation) ? Js.get(concatenation, "link") : null;
                if (!Js.isObject(link)) continue;
                JsonNode enabled = link.get("enabled");
                if (enabled != null && enabled.isBoolean() && !enabled.booleanValue()) continue;
                double target = Js.toNumber(link.get("pageId"));
                if (!isPage(target)) continue;
                String where = Js.text(row.get("label"), row.get("id"));
                links.add(new Link(target, fields(link.get("params")), where != null ? where : "?"));
            }
        }

        // Breadcrumb: items[].pageId
        JsonNode items = Js.asData(k.prop("items"));
        if (items != null && items.isArray()) {
            for (JsonNode entry : items) {
                if (!Js.isObject(entry)) continue;
                double target = Js.toNumber(entry.get("pageId"));
                if (!isPage(target)) continue;
                String label = Js.text(entry.get("label"));
                links.add(new Link(target, Map.of(), label != null ? label : Js.numberToString(target)));
            }
        }
        return links;
    }

    private static boolean isPage(double id) {
        return Double.isFinite(id) && id > 0;
    }

    private static Map<String, String> fields(JsonNode raw) {
        Map<String, String> map = new LinkedHashMap<>();
        for (Map.Entry<String, JsonNode> e : Js.entries(raw)) {
            String field = Js.text(e.getValue());
            if (field != null) map.put(e.getKey(), field);
        }
        return map;
    }

    /** Silent while nobody supplies the page list - without it every link would look dead. */
    static void linkTargets(CheckInput in, List<Finding> out) {
        List<PageCheckContext.PageInfo> pages = in.context().pages();
        if (pages == null || pages.isEmpty()) return;
        Map<Double, PageCheckContext.PageInfo> byId = new HashMap<>();
        for (PageCheckContext.PageInfo p : pages) byId.put(p.id() == null ? 0d : p.id().doubleValue(), p);

        for (Tile k : in.tiles()) {
            for (Link link : linksOf(k)) {
                String id = Js.numberToString(link.pageId());
                PageCheckContext.PageInfo target = byId.get(link.pageId());
                if (target == null) {
                    out.add(Finding.forLink("targetPageMissing", Finding.ERROR,
                            "targetMissing:" + k.path() + ":" + link.where() + ":" + id, "pageCheck.static.targetPageMissing",
                            Finding.values("tile", k.name(), "where", link.where(),
                                    "target", Js.numberValue(link.pageId())), k, link.where()));
                    continue;
                }
                if (Boolean.FALSE.equals(target.published())) {
                    out.add(Finding.forLink("targetPageNotPublished", Finding.HINT,
                            "targetDraft:" + k.path() + ":" + link.where() + ":" + id,
                            "pageCheck.static.targetPageNotPublished",
                            Finding.values("tile", k.name(), "where", link.where(),
                                    "target", target.name() != null ? target.name() : id), k, link.where()));
                }
            }
        }
    }

    /**
     * Speaks only when ALL queries of the page could be read: a link field can come from any tile of the page, and
     * whoever does not know the columns of one of them cannot miss anything.
     */
    static void linkFields(CheckInput in, List<Finding> out) {
        List<String> sqls = new ArrayList<>();
        for (Tile k : in.tiles()) {
            for (String key : List.of("query", "detailQuery")) {
                String sql = Js.text(k.prop(key));
                if (sql != null) sqls.add(sql);
            }
        }
        if (sqls.isEmpty()) return;
        SqlColumns.Select select = SqlColumns.ofAll(sqls);
        if (!select.complete()) return;

        for (Tile k : in.tiles()) {
            Set<String> missing = new LinkedHashSet<>();
            for (Link link : linksOf(k)) {
                for (String field : link.params().values()) {
                    if (!select.columns().contains(Js.lower(field))) missing.add(field);
                }
            }
            if (missing.isEmpty()) continue;
            out.add(Finding.forTile("linkFieldMissing", Finding.HINT, "linkField:" + k.path(),
                    "pageCheck.static.linkFieldMissing",
                    Finding.values("tile", k.name(), "fields", String.join(", ", missing)), k));
        }
    }
}

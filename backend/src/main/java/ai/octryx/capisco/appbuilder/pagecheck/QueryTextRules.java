package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Rules that read the text of every stored query: placeholders nobody fills ({@code placeholderWithoutSource}) and
 * the never-filled-in template a new grid comes with ({@code templateNotFilledIn}).
 */
final class QueryTextRules {

    private QueryTextRules() {
    }

    /** {@code ${...}}. */
    private static final Pattern BRACED = Pattern.compile("\\$\\{([^}]+)\\}");

    /**
     * The dollar form without braces. Only {@code dynamictabs} substitutes such a thing, and there only
     * {@code $tabParam}; everywhere else the dollar goes to the database unchanged.
     */
    private static final Pattern SINGLE_DOLLAR = Pattern.compile("\\$([A-Za-z_][A-Za-z0-9_]*)(?![A-Za-z0-9_$])");

    private static final String TAB_PLACEHOLDER = "tabParam";

    /** Tiles that provide a value under {@code ${input.<name>}} (they write window.appBuilderActionInputs). */
    private static final Set<String> INPUT_TILES = Set.of("input", "textarea", "select", "multiselect", "checkbox",
            "switch", "slider", "datepicker", "radiogroup", "rating", "filepicker");

    /**
     * The template of a freshly created grid or tabs tile: {@code SELECT * FROM table ...}. {@code table} is a
     * reserved word and cannot be a real table name unquoted - a match always means the template was never filled in.
     */
    private static final Pattern TEMPLATE = Pattern.compile("\\bfrom" + Js.WS + "+table\\b", Pattern.CASE_INSENSITIVE);

    /** The names inside {@code ${...}}, trimmed. */
    static List<String> placeholderNames(String sql) {
        List<String> names = new ArrayList<>();
        Matcher m = BRACED.matcher(sql);
        while (m.find()) names.add(Js.trim(m.group(1)));
        return names;
    }

    /**
     * Placeholders nobody on this page can fill: {@code ${filter.x}} needs a filter bar with that filter, {@code
     * ${input.x}} an input tile of that name. {@code ${param.x}} comes from the address and is not checked.
     */
    static void placeholders(CheckInput in, List<Finding> out) {
        Set<String> filterNames = new HashSet<>(headerFilterNames(in.layout()));
        // With cross-filtering on, ${filter.cf.x} is the page's cross-filter (empty until a chart is clicked)
        boolean crossFilterOn = in.layout() != null && "on".equals(in.layout().path("settings").path("crossFilter").asText(""));
        Set<String> inputNames = new HashSet<>();
        for (Tile k : in.tiles()) {
            if (k.type().equals("filterbar")) {
                JsonNode list = Js.asData(k.prop("filters"));
                if (list != null && list.isArray()) {
                    for (JsonNode f : list) {
                        String n = Js.isObject(f) ? Js.text(f.get("name")) : null;
                        if (n != null) filterNames.add(Js.lower(n));
                    }
                }
            }
            if (INPUT_TILES.contains(k.type())) {
                inputNames.add(Js.lower(k.id()));
                String state = Js.text(k.prop("stateName"));
                if (state != null) inputNames.add(Js.lower(state));
            }
        }

        for (PageQueries.FoundQuery query : in.queries()) {
            Set<String> missing = new LinkedHashSet<>();
            for (String raw : placeholderNames(query.rawSql())) {
                String small = Js.lower(raw);
                if (crossFilterOn && small.startsWith("filter.cf.")) continue;
                if (small.startsWith("filter.") && !filterNames.contains(small.substring(7))) missing.add(raw);
                else if (small.startsWith("input.") && !inputNames.contains(small.substring(6))) missing.add(raw);
            }

            // The brace-less form only after the braced one is gone - otherwise "$filter" inside "${filter.x}"
            // counts. A dollar inside a text literal ('$5.00') is no placeholder either.
            String statementOnly = SqlColumns.withoutCommentsAndLiterals(BRACED.matcher(query.rawSql()).replaceAll(" "));
            Matcher m = SINGLE_DOLLAR.matcher(statementOnly);
            while (m.find()) {
                boolean tabs = "dynamictabs".equals(query.componentType()) && m.group(1).equals(TAB_PLACEHOLDER);
                if (!tabs) missing.add("$" + m.group(1));
            }

            if (missing.isEmpty()) continue;
            out.add(Finding.forQuery("placeholderWithoutSource", Finding.ERROR, "placeholder:" + query.key(),
                    "pageCheck.static.placeholderWithoutSource",
                    Finding.values("tile", query.label(), "placeholder", String.join(", ", missing)), query));
        }
    }

    /**
     * The names the page's own "time range &amp; filters" (settings.pageFilters, frontend pagefilters/model.ts) fills:
     * each filter, the live update, and the time range with its {@code .spec}, {@code .from} and {@code .to}.
     * Lower case, like the filter bar's names above.
     */
    static Set<String> headerFilterNames(JsonNode layout) {
        Set<String> names = new HashSet<>();
        JsonNode def = layout == null ? null : Js.asData(layout.path("settings").get("pageFilters"));
        if (!Js.isObject(def)) return names;
        JsonNode list = Js.asData(def.get("filters"));
        if (list != null && list.isArray()) {
            for (JsonNode f : list) {
                String n = Js.isObject(f) ? Js.text(f.get("name")) : null;
                if (n != null) names.add(Js.lower(n));
            }
        }
        JsonNode live = def.get("live");
        if (Js.isObject(live)) names.add(Js.lower(nameOr(live, "live")));
        JsonNode time = def.get("time");
        if (Js.isObject(time)) {
            String n = Js.lower(nameOr(time, "range"));
            names.add(n);
            names.add(n + ".spec");
            names.add(n + ".from");
            names.add(n + ".to");
        }
        return names;
    }

    private static String nameOr(JsonNode node, String fallback) {
        String n = Js.text(node.get("name"));
        return n != null && n.matches("[A-Za-z_][A-Za-z0-9_-]{0,63}") ? n : fallback;
    }

    static void template(CheckInput in, List<Finding> out) {
        for (PageQueries.FoundQuery query : in.queries()) {
            if (!TEMPLATE.matcher(SqlColumns.withoutCommentsAndLiterals(query.rawSql())).find()) continue;
            out.add(Finding.forQuery("templateNotFilledIn", Finding.ERROR, "template:" + query.key(),
                    "pageCheck.static.templateNotFilledIn", Finding.values("tile", query.label()), query));
        }
    }
}

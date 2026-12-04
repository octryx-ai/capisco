package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Rules over a grid's {@code columnConfigs}: a visible column the query never fills ({@code columnWithoutData}) and a
 * header that is the raw database name ({@code rawHeading}).
 *
 * <p>Hidden columns are left out of both - they promise nobody anything, and grids often carry most of a table's
 * columns and hide the majority.
 */
final class GridColumnRules {

    private GridColumnRules() {
    }

    /** At most this many names in a message. */
    private static final int LISTED = 8;

    /** Short upper-case names ("ID", "SKU", "URL") are meant that way. */
    private static final int TECHNICAL_FROM = 4;

    private static final Pattern WS_OR_UNDERSCORE = Pattern.compile(Js.WS_OR_UNDERSCORE);
    private static final Pattern UPPER = Pattern.compile("[A-Z]");
    private static final Pattern LOWER = Pattern.compile("[a-z]");

    private static boolean hidden(JsonNode config) {
        JsonNode h = config.get("hidden");
        return h != null && ((h.isBoolean() && h.booleanValue()) || (h.isTextual() && h.textValue().equals("true")));
    }

    /**
     * The grid takes its column list from columnConfigs, not from the result - a column without a matching output
     * column stays empty, with no error and a clean header. Only when the select list could be read in full.
     */
    static void columnsWithoutData(CheckInput in, List<Finding> out) {
        for (Tile k : in.tiles()) {
            JsonNode configs = Js.asData(k.prop("columnConfigs"));
            if (!Js.isObject(configs)) continue;
            String sql = in.queryOf(k);
            if (sql == null) continue;
            SqlColumns.Select select = SqlColumns.of(sql);
            if (!select.complete()) continue;

            List<String> missing = new ArrayList<>();
            int visible = 0;
            for (Map.Entry<String, JsonNode> e : Js.entries(configs)) {
                JsonNode config = e.getValue();
                if (!Js.isObject(config) || hidden(config)) continue;
                visible++;
                String field = Js.text(config.get("field"));
                if (field == null) field = e.getKey();
                if (!select.columns().contains(Js.lower(field))) missing.add(field);
            }
            if (missing.isEmpty()) continue;

            out.add(Finding.forTile("columnWithoutData", Finding.ERROR, "columnWithoutData:" + k.path(),
                    "pageCheck.static.columnWithoutData",
                    Finding.values("tile", k.name(), "count", missing.size(), "visible", visible,
                            "returned", select.columns().size(), "columns", first(missing)), k));
        }
    }

    static void rawHeadings(CheckInput in, List<Finding> out) {
        for (Tile k : in.tiles()) {
            JsonNode configs = Js.asData(k.prop("columnConfigs"));
            if (!Js.isObject(configs)) continue;
            List<String> raw = new ArrayList<>();
            for (Map.Entry<String, JsonNode> e : Js.entries(configs)) {
                JsonNode config = e.getValue();
                if (!Js.isObject(config) || hidden(config)) continue;
                String field = Js.text(config.get("field"));
                if (field == null) field = e.getKey();
                String title = Js.text(config.get("title"));
                // Without a title the grid shows the column name itself (useTableColumns: config.title || column).
                if (title == null) {
                    if (looksTechnical(field, field)) raw.add(field);
                    continue;
                }
                // A t: key gets translated and is never raw.
                if (title.startsWith("t:")) continue;
                if (looksTechnical(title, field)) raw.add(title);
            }
            if (raw.isEmpty()) continue;
            out.add(Finding.forTile("rawHeading", Finding.HINT, "rawHeading:" + k.path(), "pageCheck.static.rawHeader",
                    Finding.values("tile", k.name(), "count", raw.size(), "columns", first(raw)), k));
        }
    }

    /**
     * Does the header look like a database column name, i.e. entirely upper or lower case (from {@link #TECHNICAL_FROM}
     * characters) or containing an underscore? Equal to the field is not enough: "Status" above {@code status} is a
     * good header.
     */
    static boolean looksTechnical(String title, String field) {
        String t = Js.trim(title);
        if (t.isEmpty()) return false;
        String a = Js.lower(WS_OR_UNDERSCORE.matcher(t).replaceAll(""));
        String b = Js.lower(WS_OR_UNDERSCORE.matcher(field).replaceAll(""));
        if (!a.equals(b)) return false;
        if (t.contains("_")) return true;
        if (t.contains(" ")) return false;
        boolean upperCased = t.equals(Js.upper(t)) && UPPER.matcher(t).find();
        boolean lowerCased = t.equals(Js.lower(t)) && LOWER.matcher(t).find();
        return (upperCased || lowerCased) && t.length() >= TECHNICAL_FROM;
    }

    private static String first(List<String> names) {
        return String.join(", ", names.subList(0, Math.min(LISTED, names.size())));
    }
}

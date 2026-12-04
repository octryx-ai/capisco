package ai.octryx.capisco.appbuilder.generate;

import ai.octryx.capisco.appbuilder.generate.GeneratePlanner.Column;
import ai.octryx.capisco.appbuilder.generate.GeneratePlanner.Dataset;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Turns the chosen building blocks into one plan tile with a fixed-shape query; identifiers match {@link #IDENT},
 * keywords come from closed lists. The query later runs through the normal dataset path.
 */
final class GenerateSql {

    private static final Pattern IDENT = Pattern.compile("[A-Za-z_][A-Za-z0-9_]{0,62}");

    private GenerateSql() {}

    static Map<String, Object> tile(String id, String label, Dataset ds, List<Column> cols, String widget, String measure,
                                    String agg, String dim, String grain, Integer topN, String secondDim) {
        Column measureCol = find(cols, measure);
        Column dimCol = find(cols, dim);
        Column timeCol = dimCol != null && "time".equals(dimCol.type()) ? dimCol
            : cols.stream().filter(c -> "time".equals(c.type())).findFirst().orElse(null);
        String value = aggregate(measureCol, agg);
        String from = ds.source();
        String name = queryName(id, label);
        Map<String, Object> fields = new LinkedHashMap<>();
        String sql;
        String type;
        String variant = null;
        switch (widget) {
            case "kpi" -> {
                type = "bignumber";
                sql = "SELECT " + value + " AS value FROM " + from;
                fields.put("valueField", "value");
            }
            case "line" -> {
                if (timeCol == null)
                    return tile(
                            id, label, ds, cols, "bar", measure, agg, dim, grain, topN, secondDim);
                type = "chart"; variant = "line";
                String bucket =
                        bucket(ds.dialect(), timeCol.name(), "none".equals(grain) ? "day" : grain);
                sql =
                        "SELECT "
                                + bucket
                                + " AS period, "
                                + value
                                + " AS value FROM "
                                + from
                                + " GROUP BY 1 ORDER BY 1";
                fields.put("xField", "period");
                fields.put("yFields", "value");
                fields.put("xValueType", "timestamp"); // axis shows dates, not raw ISO stamps
            }
            case "bar", "pie" -> {
                Column category = dimCol != null && !"time".equals(dimCol.type()) ? dimCol
                    : cols.stream().filter(c -> "category".equals(c.type())).findFirst().orElse(null);
                if (category == null)
                    return tile(
                            id, label, ds, cols, "kpi", measure, agg, dim, grain, topN, secondDim);
                type = "chart"; variant = widget;
                int limit = topN != null ? topN : "pie".equals(widget) ? 8 : 20;
                sql =
                        "SELECT "
                                + category.name()
                                + " AS category, "
                                + value
                                + " AS value FROM "
                                + from
                                + " GROUP BY 1 ORDER BY 2 DESC"
                                + limit(ds.dialect(), limit);
                fields.put("xField", "category");
                fields.put("yFields", "value");
            }
            case "heatmap" -> {
                Column x = dimCol != null ? dimCol : cols.stream().filter(c -> "category".equals(c.type())).findFirst().orElse(null);
                Column y = find(cols, secondDim);
                if (x == null || y == null)
                    return tile(
                            id, label, ds, cols, "bar", measure, agg, dim, grain, topN, secondDim);
                type = "heatmap";
                String xs =
                        "time".equals(x.type())
                                ? bucket(
                                        ds.dialect(),
                                        x.name(),
                                        "none".equals(grain) ? "day" : grain)
                                : x.name();
                sql =
                        "SELECT "
                                + xs
                                + " AS x, "
                                + y.name()
                                + " AS y, "
                                + value
                                + " AS value FROM "
                                + from
                                + " GROUP BY 1, 2";
                fields.put("xField", "x");
                fields.put("yField", "y");
                fields.put("valueField", "value");
            }
            case "histogram" -> {
                if (measureCol == null || !"number".equals(measureCol.type()))
                    return tile(
                            id, label, ds, cols, "kpi", measure, agg, dim, grain, topN, secondDim);
                type = "histogram";
                sql =
                        "SELECT "
                                + measureCol.name()
                                + " AS value FROM "
                                + from
                                + " WHERE "
                                + measureCol.name()
                                + " IS NOT NULL";
                fields.put("valueField", "value");
            }
            default -> { // table
                type = "aggrid";
                String order = timeCol != null ? " ORDER BY " + timeCol.name() + " DESC" : "";
                sql = "SELECT * FROM " + from + order;
            }
        }
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("name", name);
        query.put(
                "datasetId",
                ds.id().matches("\\d{1,18}") ? (Object) Long.valueOf(ds.id()) : ds.id());
        query.put("kind", "sql");
        query.put("sql", sql);
        if ("aggrid".equals(type) || "histogram".equals(type)) query.put("limit", 500);
        Map<String, Object> tile = new LinkedHashMap<>();
        tile.put("id", id);
        tile.put("widget", type);
        if (variant != null) tile.put("variant", variant);
        tile.put("label", capitalise(label));
        tile.put("query", query);
        tile.put("fields", fields);
        return tile;
    }

    static String aggregate(Column measure, String agg) {
        if (measure == null) return "count(*)";
        String c = measure.name();
        boolean numeric = "number".equals(measure.type());
        return switch (agg == null ? "count" : agg) {
            case "sum" -> numeric ? "sum(" + c + ")" : "count(" + c + ")";
            case "avg" -> numeric ? "avg(" + c + ")" : "count(" + c + ")";
            case "max" -> "max(" + c + ")";
            case "min" -> "min(" + c + ")";
            case "distinct" -> "count(DISTINCT " + c + ")";
            default -> "count(" + c + ")";
        };
    }

    /** Time bucket per SQL dialect; unknown dialects get the raw column (still correct, just not bucketed). */
    static String bucket(String dialect, String column, String grain) {
        String g = switch (grain) { case "hour", "week", "month" -> grain; default -> "day"; };
        String d = dialect == null ? "" : dialect.toLowerCase(Locale.ROOT);
        if (d.contains("postgres") || d.contains("redshift") || d.contains("duckdb"))
            return "date_trunc('" + g + "', " + column + ")";
        if (d.contains("clickhouse")) return switch (g) {
            case "hour" -> "toStartOfHour(" + column + ")";
            case "week" -> "toStartOfWeek(" + column + ")";
            case "month" -> "toStartOfMonth(" + column + ")";
            default -> "toStartOfDay(" + column + ")";
        };
        if (d.contains("sqlserver")) return "DATETRUNC(" + g + ", " + column + ")";
        if (d.contains("mysql") || d.contains("mariadb")) return switch (g) {
            case "hour" -> "DATE_FORMAT(" + column + ", '%Y-%m-%d %H:00')";
            case "month" -> "DATE_FORMAT(" + column + ", '%Y-%m-01')";
            default -> "DATE(" + column + ")";
        };
        return column;
    }

    static String limit(String dialect, int n) {
        String d = dialect == null ? "" : dialect.toLowerCase(Locale.ROOT);
        return d.contains("sqlserver") ? "" : " LIMIT " + n;
    }

    static String queryName(String id, String label) {
        String slug =
                label.toLowerCase(Locale.ROOT)
                        .replaceAll("[^a-z0-9]+", "_")
                        .replaceAll("^_+|_+$", "");
        if (slug.length() > 32) slug = slug.substring(0, 32).replaceAll("_+$", "");
        return "gen_" + (slug.isEmpty() ? id : slug);
    }

    /** The FROM target of a dataset: its table, or its query embedded as a sub-select. */
    static String source(String tableName, String query) {
        if (tableName != null && !tableName.isBlank()) {
            for (String part : tableName.split("\\.")) {
                if (!IDENT.matcher(part).matches())
                    throw new IllegalArgumentException("generate.unsupportedDataset");
            }
            return tableName;
        }
        if (query != null && !query.isBlank()) {
            String q = query.strip().replaceAll(";+\\s*$", "");
            return "(\n" + q + "\n) AS d";
        }
        throw new IllegalArgumentException("generate.unsupportedDataset");
    }

    private static Column find(List<Column> cols, String name) {
        if (name == null) return null;
        return cols.stream().filter(c -> c.name().equals(name)).findFirst().orElse(null);
    }

    private static String capitalise(String s) {
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
}

package ai.octryx.capisco.appbuilder.chart.sql;

import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetFieldCoercion;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Compiles a {@link ChartPlan} to a single-level statement so tenant, RLS and user conditions land on the top-level
 * FROM. Columns are aliased {@code __x}, {@code __g1..}, {@code __m1..} to avoid ClickHouse alias shadowing.
 */
public final class ChartCompiler {

    private ChartCompiler() {
    }

    /** One series of a top-N ranking: its values in the order of {@link #seriesFields}. */
    public record Series(List<Object> values) {
    }

    /** @param top the ranking from {@link #seriesSql}, null when the plan has no series limit */
    public static String chartSql(ChartPlan p, List<Series> top) {
        return chartSql(p, top, alias -> alias, p.rowLimit() + 1);
    }

    /**
     * The chart as one SQL statement with the answer's column names, for an SQL page query. Null when one statement
     * cannot give the answer (top N, comparison, band).
     */
    public static String pageSql(ChartPlan p) {
        if (p.seriesLimit() != null || p.shifted()) {
            return null;
        }
        ChartPlan q = p.withDialect(p.dialect().qualified());
        Map<String, String> names = names(q);
        return chartSql(q, null, alias -> names.getOrDefault(alias, alias), p.rowLimit());
    }

    /** @param as the name an internal column alias ({@code __x}, {@code __g1}, {@code __m1} ...) is written with */
    private static String chartSql(ChartPlan p, List<Series> top, java.util.function.UnaryOperator<String> as, int limit) {
        ChartDialect d = p.dialect();
        if (p.seriesLimit() != null && top == null) {
            throw new IllegalStateException("run the series statement first");
        }
        List<String> select = new ArrayList<>();
        List<String> groupKeys = new ArrayList<>();
        String xKey = null;
        if (p.x() != null) {
            xKey = p.x().time() ? d.bucket(xLocal(p), p.x().grain()) : seriesKey(p, p.x().field(), top);
            select.add((p.x().time() ? d.format(xKey) : xKey) + " AS \"" + as.apply("__x") + "\"");
            groupKeys.add(xKey);
        }
        List<String> dimKeys = new ArrayList<>();
        for (int i = 0; i < p.groupBy().size(); i++) {
            String key = seriesKey(p, p.groupBy().get(i), top);
            select.add(key + " AS \"" + as.apply("__g" + (i + 1)) + "\"");
            groupKeys.add(key);
            dimKeys.add(key);
        }
        for (ChartPlan.Metric m : p.metrics()) {
            String value = d.metric(m.expression(), p.shifted() ? "__k = 0" : null);
            select.add(value + " AS \"" + as.apply(m.sqlAlias()) + "\"");
            for (int k = 1; k <= p.shifts().size(); k++) {
                select.add(d.metric(m.expression(), "__k = " + k) + " AS \"" + as.apply(m.sqlAlias() + "_s" + k) + "\"");
            }
            if (p.contribution() != null) {
                List<String> partition = p.contribution().row() ? (xKey == null ? List.of() : List.of(xKey)) : dimKeys;
                select.add(d.toDouble(value) + " / NULLIF(SUM(" + value + ") OVER ("
                        + (partition.isEmpty() ? "" : "PARTITION BY " + String.join(", ", partition)) + "), 0) AS \""
                        + as.apply(m.sqlAlias() + "_share") + "\"");
            }
        }
        StringBuilder sql = new StringBuilder("SELECT ").append(String.join(",\n       ", select)).append('\n');
        sql.append(from(p, p.shifted()));
        List<String> where = where(p, p.shifted());
        if (p.seriesLimit() != null && !p.seriesLimit().other()) {
            where.add(member(p, top));
        }
        appendWhere(sql, where);
        if (!groupKeys.isEmpty()) {
            sql.append("\nGROUP BY ").append(String.join(", ", groupKeys));
        }
        sql.append("\nORDER BY ").append(p.sort().stream()
                .map(s -> "\"" + as.apply(alias(p, s.by())) + "\"" + (s.desc() ? " DESC" : " ASC")).collect(Collectors.joining(", ")));
        sql.append("\nLIMIT ").append(limit);
        return sql.toString();
    }

    /** The ranking of the series for a top N: the first {@code count} by the limit's metric over the whole range. */
    public static String seriesSql(ChartPlan p) {
        ChartDialect d = p.dialect();
        List<DatasetSemantics.Field> fields = seriesFields(p);
        List<String> select = new ArrayList<>();
        for (int i = 0; i < fields.size(); i++) {
            select.add(d.quote(fields.get(i).name()) + " AS \"__g" + (i + 1) + "\"");
        }
        select.add(d.metric(p.seriesLimit().metric().expression(), null) + " AS \"__rank\"");
        StringBuilder sql = new StringBuilder("SELECT ").append(String.join(",\n       ", select)).append('\n');
        sql.append(from(p, false));
        appendWhere(sql, where(p, false));
        String keys = fields.stream().map(f -> d.quote(f.name())).collect(Collectors.joining(", "));
        sql.append("\nGROUP BY ").append(keys);
        sql.append("\nORDER BY \"__rank\" DESC NULLS LAST, ").append(fields.stream()
                .map(f -> d.quote(f.name()) + " ASC").collect(Collectors.joining(", ")));
        sql.append("\nLIMIT ").append(p.seriesLimit().count());
        return sql.toString();
    }

    /** The fields a top N ranks: the groupBy fields, or the category on x when there are none. */
    public static List<DatasetSemantics.Field> seriesFields(ChartPlan p) {
        return p.groupBy().isEmpty() ? List.of(p.x().field()) : p.groupBy();
    }

    /** The ranking's rows as series, values typed for their fields (they go back into SQL as literals). */
    public static List<Series> series(ChartPlan p, List<Map<String, Object>> rows) {
        List<DatasetSemantics.Field> fields = seriesFields(p);
        List<Series> out = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            List<Object> values = new ArrayList<>();
            for (int i = 0; i < fields.size(); i++) {
                values.add(typed(fields.get(i), value(row, "__g" + (i + 1)), p));
            }
            out.add(new Series(values));
        }
        return out;
    }

    /** One clicked point: the x bucket (local text) or category, and the group values. */
    public record Point(Object x, Map<String, Object> groups) {
    }

    /** The rows behind one point: the dataset's drill columns, under the chart's filters and range, newest first. */
    public static String drillSql(ChartPlan p, Point point, List<Series> top) {
        return ChartDrillSql.of(p, point, top);
    }

    /** The x time field in the chart's zone; with shifts moved by the offset of the row's shift index. */
    private static String xLocal(ChartPlan p) {
        ChartDialect d = p.dialect();
        String local = d.local(d.quote(p.x().field().name()), p.sqlZone());
        if (!p.shifted()) {
            return local;
        }
        StringBuilder c = new StringBuilder("CASE __k");
        for (int k = 1; k <= p.shifts().size(); k++) {
            c.append(" WHEN ").append(k).append(" THEN ").append(d.shifted(local, p.shifts().get(k - 1)));
        }
        return c.append(" ELSE ").append(local).append(" END").toString();
    }

    /** A series field: itself, or with a top N and rest "other" the field where it is in the top, else the other label. */
    private static String seriesKey(ChartPlan p, DatasetSemantics.Field f, List<Series> top) {
        ChartDialect d = p.dialect();
        boolean ranked = p.seriesLimit() != null && p.seriesLimit().other() && seriesFields(p).contains(f);
        if (!ranked) {
            return d.quote(f.name());
        }
        return "CASE WHEN " + member(p, top) + " THEN " + d.toText(d.quote(f.name())) + " ELSE "
                + d.text(p.seriesLimit().otherLabel()) + " END";
    }

    /** Is the row's series one of the top N? An OR of the ranked value tuples; false when there are none. */
    static String member(ChartPlan p, List<Series> top) {
        ChartDialect d = p.dialect();
        List<DatasetSemantics.Field> fields = seriesFields(p);
        if (top == null || top.isEmpty()) {
            return "1 = 0";
        }
        List<String> tuples = new ArrayList<>();
        for (Series s : top) {
            List<String> parts = new ArrayList<>();
            for (int i = 0; i < fields.size(); i++) {
                Object v = s.values().get(i);
                String col = d.quote(fields.get(i).name());
                parts.add(v == null ? col + " IS NULL" : col + " = " + d.literal(v));
            }
            tuples.add(parts.size() == 1 ? parts.get(0) : "(" + String.join(" AND ", parts) + ")");
        }
        return "(" + String.join(" OR ", tuples) + ")";
    }

    static String from(ChartPlan p, boolean shifted) {
        String from = "FROM " + p.dataset().relation() + " AS __src";
        if (!shifted) {
            return from;
        }
        List<Integer> indexes = new ArrayList<>();
        for (int k = 0; k <= p.shifts().size(); k++) {
            indexes.add(k);
        }
        return from + "\n" + p.dialect().shiftJoin(indexes);
    }

    /**
     * Range and filters. With shifts the rows of every shift's earlier range are read - each only under its own index -
     * plus the same ranges once more without the index, so the engine can still prune by time (a year-ago comparison
     * reads two days, not the year between them).
     */
    static List<String> where(ChartPlan p, boolean shifted) {
        ChartDialect d = p.dialect();
        List<String> out = new ArrayList<>();
        if (p.range() != null) {
            String t = d.quote(p.range().field().name());
            List<TimeWindow> windows = new ArrayList<>(List.of(p.range().window()));
            if (shifted) {
                p.shifts().forEach(o -> windows.add(p.range().window().earlier(o, p.zone())));
            }
            List<String> spans = new ArrayList<>();
            List<String> per = new ArrayList<>();
            for (int k = 0; k < windows.size(); k++) {
                String span = t + " >= " + d.literal(windows.get(k).from()) + " AND " + t + " < " + d.literal(windows.get(k).to());
                spans.add(span);
                per.add("__k = " + k + " AND " + span);
            }
            out.add(String.join("\n    OR ", spans));
            if (shifted) {
                out.add(String.join("\n    OR ", per));
            }
        }
        p.filters().forEach(c -> out.add(d.condition(c)));
        return out;
    }

    static void appendWhere(StringBuilder sql, List<String> where) {
        if (!where.isEmpty()) {
            sql.append("\nWHERE ").append(where.stream().map(w -> "(" + w + ")").collect(Collectors.joining("\n  AND ")));
        }
    }

    private static String alias(ChartPlan p, String by) {
        if (by.equals("x")) {
            return "__x";
        }
        for (int i = 0; i < p.groupBy().size(); i++) {
            if (p.groupBy().get(i).name().equals(by)) {
                return "__g" + (i + 1);
            }
        }
        return p.metrics().stream().filter(m -> m.id().equals(by)).findFirst().orElseThrow().sqlAlias();
    }

    /** Statement column -> answer column: x and groups by their field name, metrics by their id. */
    public static Map<String, String> names(ChartPlan p) {
        Map<String, String> out = new LinkedHashMap<>();
        if (p.x() != null) {
            out.put("__x", p.x().field().name());
        }
        for (int i = 0; i < p.groupBy().size(); i++) {
            out.put("__g" + (i + 1), p.groupBy().get(i).name());
        }
        for (ChartPlan.Metric m : p.metrics()) {
            out.put(m.sqlAlias(), m.id());
            for (int k = 1; k <= p.shifts().size(); k++) {
                out.put(m.sqlAlias() + "_s" + k, m.id() + "__s" + k);
            }
            if (p.contribution() != null) {
                out.put(m.sqlAlias() + "_share", m.id() + "__share");
            }
        }
        return out;
    }

    /** A value from a row, by name in any case (drivers differ in the case of labels). */
    public static Object value(Map<String, Object> row, String name) {
        if (row.containsKey(name)) {
            return row.get(name);
        }
        for (Map.Entry<String, Object> e : row.entrySet()) {
            if (e.getKey().equalsIgnoreCase(name)) {
                return e.getValue();
            }
        }
        return null;
    }

    /** A value of a field as the planner types it; driver types (UUID, BigInteger ...) are read as their text. */
    static Object typed(DatasetSemantics.Field f, Object raw, ChartPlan p) {
        if (raw == null) {
            return null;
        }
        Object v = raw instanceof String || raw instanceof Number || raw instanceof Boolean ? raw : String.valueOf(raw);
        return DatasetFieldCoercion.coerce(f.type(), v, p.zone());
    }
}

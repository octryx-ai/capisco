package ai.octryx.capisco.appbuilder.chart.sql;

import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;

/** The drill statement: the rows behind one clicked chart point. */
final class ChartDrillSql {

    private ChartDrillSql() {
    }

    static String of(ChartPlan p, ChartCompiler.Point point, List<ChartCompiler.Series> top) {
        ChartDialect d = p.dialect();
        List<String> where = ChartCompiler.where(p, false);
        Map<String, Object> groups = point.groups() == null ? Map.of() : point.groups();
        boolean xIsSeries = p.seriesLimit() != null && p.groupBy().isEmpty();
        if (p.x() != null) {
            if (p.x().time()) {
                LocalDateTime start = bucketStart(point.x(), p.x().grain());
                Instant from = start.atZone(p.zone()).toInstant();
                Instant to = p.x().grain().next(start).atZone(p.zone()).toInstant();
                String t = d.quote(p.x().field().name());
                where.add(t + " >= " + d.literal(from) + " AND " + t + " < " + d.literal(to));
            } else if (!(xIsSeries && isOther(p, point.x()))) {
                where.add(equal(p, p.x().field(), point.x()));
            }
        }
        boolean other = false;
        for (DatasetSemantics.Field g : p.groupBy()) {
            if (!groups.containsKey(g.name())) {
                throw ChartPlanner.refused("the point names no value for '" + g.name() + "'");
            }
            Object v = groups.get(g.name());
            if (p.seriesLimit() != null && p.seriesLimit().other() && isOther(p, v)) {
                other = true;
                continue;
            }
            where.add(equal(p, g, v));
        }
        if (other || xIsSeries && isOther(p, point.x())) {
            where.add("NOT (" + ChartCompiler.member(p, top) + ")");
        }
        List<String> select = p.drill().columns().stream().map(f -> d.quote(f.name())).toList();
        StringBuilder sql = new StringBuilder("SELECT ").append(String.join(", ", select)).append('\n');
        sql.append(ChartCompiler.from(p, false));
        ChartCompiler.appendWhere(sql, where);
        DatasetSemantics.Field time = p.range() != null ? p.range().field() : p.x() != null && p.x().time() ? p.x().field() : null;
        if (time != null) {
            sql.append("\nORDER BY ").append(d.quote(time.name())).append(" DESC");
        }
        sql.append("\nLIMIT ").append(p.drill().limit());
        return sql.toString();
    }

    private static boolean isOther(ChartPlan p, Object value) {
        return p.seriesLimit() != null && p.seriesLimit().other() && p.seriesLimit().otherLabel().equals(value);
    }

    private static String equal(ChartPlan p, DatasetSemantics.Field f, Object raw) {
        Object v = ChartCompiler.typed(f, raw, p);
        return v == null ? p.dialect().quote(f.name()) + " IS NULL" : p.dialect().quote(f.name()) + " = " + p.dialect().literal(v);
    }

    static LocalDateTime bucketStart(Object x, Grain grain) {
        if (!(x instanceof String s)) {
            throw ChartPlanner.refused("the point needs its x bucket as text yyyy-MM-ddTHH:mm:ss");
        }
        try {
            return grain.truncate(LocalDateTime.parse(s.trim().replace(' ', 'T')));
        } catch (DateTimeParseException e) {
            throw ChartPlanner.refused("the point's x bucket '" + (s.length() > 40 ? s.substring(0, 40) : s)
                    + "' is no local date-time");
        }
    }
}

package ai.octryx.capisco.appbuilder.chart.sql;

import ai.octryx.capisco.appbuilder.query.SqlTemplateFiller;
import ai.octryx.capisco.datamanagement.dataset.semantics.Aggregation;
import ai.octryx.capisco.datamanagement.dataset.semantics.Condition;
import ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

/**
 * How a chart is written for one database: the compiler decides what the statement does, a dialect spells the pieces
 * that differ (time buckets, time zones, percentiles, the shift join, literals). Everything it writes comes from names
 * the planner checked and typed values ({@link #literal}), never from request text.
 */
public abstract class ChartDialect {

    static final DateTimeFormatter LITERAL_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss.SSS").withZone(ZoneOffset.UTC);

    public abstract String name();

    /** Whether median / pxx are approximations on this engine. */
    public abstract boolean approximateQuantiles();

    /** The dialect for a JDBC driver class; null when charts do not support the engine. */
    public static ChartDialect ofDriver(String driverClass) {
        String d = driverClass == null ? "" : driverClass.toLowerCase(Locale.ROOT);
        if (d.contains("clickhouse")) return new ClickHouseDialect();
        if (d.contains("postgresql")) return new PostgresDialect();
        if (d.contains("trino")) return new TrinoDialect();
        return null;
    }

    public static ChartDialect named(String name) {
        return switch (name) {
            case "clickhouse" -> new ClickHouseDialect();
            case "postgresql" -> new PostgresDialect();
            case "trino" -> new TrinoDialect();
            default -> throw new IllegalArgumentException("Unknown dialect " + name);
        };
    }

    // ------------------------------------------------------------------ names and values

    /** The source alias every column is read through, or null for plain names (see {@link #qualified()}). */
    private String qualifier;

    /**
     * The same dialect, reading every column through the source alias: {@code __src."event_ts"}. A statement whose
     * output columns carry the names of dataset fields needs it - on ClickHouse an alias equal to a column name would
     * otherwise take the column's place in WHERE and GROUP BY ({@link ChartCompiler#pageSql}).
     */
    public ChartDialect qualified() {
        ChartDialect copy = named(name());
        copy.qualifier = "__src";
        return copy;
    }

    /** A checked name ({@code [A-Za-z_][A-Za-z0-9_]*}) as a quoted identifier - all three engines read double quotes. */
    public String quote(String identifier) {
        if (!identifier.matches("[A-Za-z_][A-Za-z0-9_]{0,99}")) {
            throw new IllegalStateException("Not a checked name: " + identifier);
        }
        return (qualifier == null ? "" : qualifier + ".") + "\"" + identifier + "\"";
    }

    /** A typed value as a literal: number from its BigDecimal, boolean as TRUE/FALSE, time from its instant, text escaped. */
    public String literal(Object value) {
        return switch (value) {
            case null -> "NULL";
            case BigDecimal n -> n.toPlainString();
            case Integer n -> String.valueOf(n);
            case Long n -> String.valueOf(n);
            case Boolean b -> b ? "TRUE" : "FALSE";
            case Instant t -> timestamp(t);
            case String s -> text(s);
            default -> throw new IllegalStateException("No literal for " + value.getClass().getSimpleName());
        };
    }

    /** Text as a string literal - the rules of SqlTemplateFiller (ClickHouse: unhex for ' and \). */
    public String text(String s) {
        SqlTemplateFiller.Dialect d = backslashEscapes() ? SqlTemplateFiller.Dialect.BACKSLASH : SqlTemplateFiller.Dialect.STANDARD;
        String hex = SqlTemplateFiller.hexLiteral(s, d);
        return hex != null ? hex : "'" + SqlTemplateFiller.escape(s, d) + "'";
    }

    protected boolean backslashEscapes() {
        return false;
    }

    /** A point in time as a typed timestamp literal (UTC). */
    public abstract String timestamp(Instant t);

    // ------------------------------------------------------------------ time

    /** The time field in the chart's zone; unchanged when the chart names no zone. Zone names are checked IANA ids. */
    public abstract String local(String column, String zone);

    /** A local time moved later by the offset, calendar-aware. */
    public abstract String shifted(String local, Offset offset);

    /** The start of the bucket the local time falls in. */
    public abstract String bucket(String local, Grain grain);

    /** A bucket start as text yyyy-MM-dd'T'HH:mm:ss. */
    public abstract String format(String bucket);

    // ------------------------------------------------------------------ aggregates and expressions

    /** An aggregate over an argument; {@code argument} null = the rows (only count). */
    public String aggregate(Aggregation a, String argument) {
        return switch (a) {
            case SUM -> "SUM(" + argument + ")";
            case AVG -> "AVG(" + argument + ")";
            case MIN -> "MIN(" + argument + ")";
            case MAX -> "MAX(" + argument + ")";
            case COUNT -> argument == null ? "COUNT(*)" : "COUNT(" + argument + ")";
            case COUNT_DISTINCT -> "COUNT(DISTINCT " + argument + ")";
            case MEDIAN, P90, P95, P99 -> quantile(a.quantile, argument);
        };
    }

    protected abstract String quantile(double q, String argument);

    /** A value as text (the "Other" bucket of a top-N group). */
    public abstract String toText(String expression);

    /** A value as floating point (the numerator of a division). */
    public abstract String toDouble(String expression);

    /**
     * The shift join: every row once per shift index 0..n, under the name {@code __k}. It stands behind the FROM item,
     * so the tenant condition still targets the source on the top level.
     */
    public abstract String shiftJoin(List<Integer> indexes);

    /**
     * A metric expression as SQL. {@code extra} is an additional row condition for every aggregate in it (the shift
     * index of a comparison), null for none - each aggregate then reads AGG(CASE WHEN cond THEN arg END), which every
     * engine supports and which the masking lineage still reads as a count where it is one.
     */
    public String metric(MetricExpression.Node node, String extra) {
        return switch (node) {
            case MetricExpression.Num n -> n.value().toPlainString();
            case MetricExpression.Neg n -> "(-" + metric(n.inner(), extra) + ")";
            case MetricExpression.Bin b -> b.op() == '/'
                    ? "(" + toDouble(metric(b.left(), extra)) + " / NULLIF(" + metric(b.right(), extra) + ", 0))"
                    : "(" + metric(b.left(), extra) + " " + b.op() + " " + metric(b.right(), extra) + ")";
            case MetricExpression.Agg a -> aggregate(a, extra);
            case MetricExpression.Ref r -> throw new IllegalStateException("unresolved metric " + r.metric());
        };
    }

    private String aggregate(MetricExpression.Agg a, String extra) {
        String cond = and(extra, a.where());
        if (a.field() == null) {
            return cond == null ? "COUNT(*)" : "COUNT(CASE WHEN " + cond + " THEN 1 END)";
        }
        String arg = quote(a.field());
        return aggregate(a.aggregation(), cond == null ? arg : "CASE WHEN " + cond + " THEN " + arg + " END");
    }

    /**
     * An extra SQL predicate (an atom such as {@code "__k" = 1}) and a condition, joined. Written with as few
     * parentheses as precedence allows: the masking lineage reads {@code COUNT(...)} as a count only up to one inner
     * level of parentheses, and a count must stay a count.
     */
    String and(String extra, Condition c) {
        if (c == null) return extra;
        return extra == null ? condition(c, OR) : extra + " AND " + condition(c, AND);
    }

    private static final int OR = 1;
    private static final int AND = 2;
    private static final int NOT = 3;
    private static final int ATOM = 4;

    /** A typed condition as SQL. */
    public String condition(Condition c) {
        return condition(c, OR);
    }

    private String condition(Condition c, int parent) {
        int own = switch (c) {
            case Condition.Or x -> OR;
            case Condition.And x -> AND;
            case Condition.Not x -> NOT;
            default -> ATOM;
        };
        String sql = switch (c) {
            case Condition.Compare x -> quote(x.field()) + " " + (x.op().equals("like") ? "LIKE" : x.op().equals("!=") ? "<>" : x.op())
                    + " " + literal(x.value());
            case Condition.In x -> x.values().isEmpty()
                    ? (x.negated() ? "1 = 1" : "1 = 0")
                    : quote(x.field()) + (x.negated() ? " NOT IN (" : " IN (")
                    + x.values().stream().map(this::literal).collect(Collectors.joining(", ")) + ")";
            case Condition.Between x -> quote(x.field()) + " BETWEEN " + literal(x.low()) + " AND " + literal(x.high());
            case Condition.IsNull x -> quote(x.field()) + (x.negated() ? " IS NOT NULL" : " IS NULL");
            case Condition.And x -> x.parts().stream().map(p -> condition(p, AND + 1)).collect(Collectors.joining(" AND "));
            case Condition.Or x -> x.parts().stream().map(p -> condition(p, OR + 1)).collect(Collectors.joining(" OR "));
            case Condition.Not x -> "NOT " + condition(x.inner(), ATOM);
        };
        // BETWEEN carries an AND of its own: inside an AND list it is safe, under NOT it gets parentheses like a list
        boolean wrap = own < parent || (c instanceof Condition.Between && parent == ATOM);
        return wrap ? "(" + sql + ")" : sql;
    }
}

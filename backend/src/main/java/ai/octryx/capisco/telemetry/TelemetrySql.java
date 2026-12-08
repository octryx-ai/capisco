package ai.octryx.capisco.telemetry;

import ai.octryx.capisco.appbuilder.chart.sql.ChartDialect;

import java.time.Instant;

/**
 * The SQL pieces telemetry queries need beyond the chart dialect, for ClickHouse, PostgreSQL (attributes as jsonb)
 * and Trino. Names are checked identifiers, values literals of the dialect; nothing from a request is spliced.
 */
final class TelemetrySql {

    private final ChartDialect dialect;

    TelemetrySql(ChartDialect dialect) {
        this.dialect = dialect;
    }

    String name() {
        return dialect.name();
    }

    String col(String column) {
        return dialect.quote(column);
    }

    String text(String value) {
        return dialect.text(value);
    }

    String time(Instant t) {
        return dialect.timestamp(t);
    }

    /** The value of one key of a key-value column, as text. */
    String mapValue(String mapColumn, String key) {
        String m = col(mapColumn);
        return switch (dialect.name()) {
            case "clickhouse" -> m + "[" + text(key) + "]";
            case "trino" -> "element_at(" + m + ", " + text(key) + ")";
            default -> "(" + m + " ->> " + text(key) + ")";
        };
    }

    /** A whole key-value column as JSON text. */
    String mapJson(String mapColumn) {
        String m = col(mapColumn);
        return switch (dialect.name()) {
            case "clickhouse" -> "toJSONString(" + m + ")";
            case "trino" -> "json_format(CAST(" + m + " AS JSON))";
            default -> "CAST(" + m + " AS TEXT)";
        };
    }

    /** Case-insensitive "contains" of a text value. */
    String contains(String expression, String value) {
        return switch (dialect.name()) {
            case "clickhouse" -> "positionCaseInsensitive(" + expression + ", " + text(value) + ") > 0";
            default -> "strpos(lower(" + expression + "), lower(" + text(value) + ")) > 0";
        };
    }

    /** A time column as milliseconds since the epoch. */
    String epochMillis(String expression) {
        return switch (dialect.name()) {
            case "clickhouse" -> "toUnixTimestamp64Milli(toDateTime64(" + expression + ", 3, 'UTC'))";
            case "trino" -> "CAST(to_unixtime(" + expression + ") * 1000 AS BIGINT)";
            default -> "CAST(extract(epoch FROM " + expression + ") * 1000 AS BIGINT)";
        };
    }

    /** The start of the bucket of {@code seconds} a time falls in, as milliseconds since the epoch. */
    String bucketMillis(String expression, long seconds) {
        String ms = epochMillis(expression);
        long width = seconds * 1000;
        return switch (dialect.name()) {
            case "clickhouse" -> "intDiv(" + ms + ", " + width + ") * " + width;
            default -> "(" + ms + " / " + width + ") * " + width;
        };
    }

    /** A duration expression (a quoted, maybe qualified column) in milliseconds, given its unit. */
    String durationMs(String c, String unit) {
        return switch (unit) {
            case "ns" -> "(" + c + " / 1000000.0)";
            case "us" -> "(" + c + " / 1000.0)";
            case "s" -> "(" + c + " * 1000.0)";
            default -> "(" + c + " * 1.0)";
        };
    }

    /** The 95th percentile of an expression. */
    String p95(String expression) {
        return quantile(expression, "0.95");
    }

    /** A percentile ({@code level} between 0 and 1, as text) of an expression. */
    String quantile(String expression, String level) {
        return switch (dialect.name()) {
            case "clickhouse" -> "quantile(" + level + ")(" + expression + ")";
            case "trino" -> "approx_percentile(" + expression + ", " + level + ")";
            default -> "percentile_cont(" + level + ") WITHIN GROUP (ORDER BY " + expression + ")";
        };
    }

    /** A count of rows where a condition holds. */
    String countIf(String condition) {
        return dialect.name().equals("clickhouse") ? "countIf(" + condition + ")"
                : "count(CASE WHEN " + condition + " THEN 1 END)";
    }
}

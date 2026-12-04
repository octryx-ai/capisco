package ai.octryx.capisco.appbuilder.chart.sql;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Trino (the data lake). Zones via {@code AT TIME ZONE} (timestamp with time zone, so {@code date_add} is calendar-aware
 * in it); 5 and 15 minutes from the minute; percentiles are {@code approx_percentile} (an approximation).
 */
public class TrinoDialect extends ChartDialect {

    @Override
    public String name() {
        return "trino";
    }

    @Override
    public boolean approximateQuantiles() {
        return true;
    }

    @Override
    public String timestamp(Instant t) {
        return "TIMESTAMP '" + LITERAL_TIME.format(t) + " UTC'";
    }

    @Override
    public String local(String column, String zone) {
        return zone == null ? column : "(" + column + " AT TIME ZONE '" + zone + "')";
    }

    @Override
    public String shifted(String local, Offset offset) {
        String unit = offset.unit() == ChronoUnit.DAYS ? "day" : offset.unit() == ChronoUnit.MONTHS ? "month" : "year";
        return "date_add('" + unit + "', " + offset.amount() + ", " + local + ")";
    }

    @Override
    public String bucket(String local, Grain grain) {
        return switch (grain) {
            case FIVE_MINUTES, FIFTEEN_MINUTES -> "date_add('minute', -(minute(" + local + ") % " + grain.amount
                    + "), date_trunc('minute', " + local + "))";
            default -> "date_trunc('" + grain.wire + "', " + local + ")";
        };
    }

    @Override
    public String format(String bucket) {
        return "date_format(" + bucket + ", '%Y-%m-%dT%H:%i:%s')";
    }

    @Override
    protected String quantile(double q, String argument) {
        return "approx_percentile(CAST(" + argument + " AS DOUBLE), " + q + ")";
    }

    @Override
    public String toText(String expression) {
        return "CAST(" + expression + " AS VARCHAR)";
    }

    @Override
    public String toDouble(String expression) {
        return "CAST(" + expression + " AS DOUBLE)";
    }

    @Override
    public String shiftJoin(List<Integer> indexes) {
        return "CROSS JOIN UNNEST(ARRAY[" + indexes.stream().map(String::valueOf).collect(Collectors.joining(", "))
                + "]) AS __s(__k)";
    }
}

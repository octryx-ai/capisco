package ai.octryx.capisco.appbuilder.chart.sql;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.stream.Collectors;

/**
 * ClickHouse. Time zones go into the value ({@code toTimeZone}), so bucketing and calendar arithmetic
 * ({@code addDays} ...) happen in that zone; percentiles are {@code quantile} (an approximation); the shift join is an
 * ARRAY JOIN, which the tenant filter and the masking lineage both read.
 */
public class ClickHouseDialect extends ChartDialect {

    @Override
    public String name() {
        return "clickhouse";
    }

    @Override
    public boolean approximateQuantiles() {
        return true;
    }

    @Override
    protected boolean backslashEscapes() {
        return true;
    }

    @Override
    public String timestamp(Instant t) {
        return "toDateTime64('" + LITERAL_TIME.format(t) + "', 3, 'UTC')";
    }

    @Override
    public String local(String column, String zone) {
        return zone == null ? column : "toTimeZone(" + column + ", '" + zone + "')";
    }

    @Override
    public String shifted(String local, Offset offset) {
        String fn = offset.unit() == ChronoUnit.DAYS ? "addDays" : offset.unit() == ChronoUnit.MONTHS ? "addMonths" : "addYears";
        return fn + "(" + local + ", " + offset.amount() + ")";
    }

    @Override
    public String bucket(String local, Grain grain) {
        String unit = switch (grain.unit) {
            case MINUTES -> "MINUTE";
            case HOURS -> "HOUR";
            case DAYS -> "DAY";
            case WEEKS -> "WEEK";
            case MONTHS -> "MONTH";
            default -> "YEAR";
        };
        return "toStartOfInterval(" + local + ", INTERVAL " + grain.amount + " " + unit + ")";
    }

    @Override
    public String format(String bucket) {
        return "formatDateTime(" + bucket + ", '%Y-%m-%dT%H:%i:%S')";
    }

    @Override
    protected String quantile(double q, String argument) {
        return "quantile(" + q + ")(" + argument + ")";
    }

    @Override
    public String toText(String expression) {
        return "toString(" + expression + ")";
    }

    @Override
    public String toDouble(String expression) {
        return expression; // "/" always divides in Float64
    }

    @Override
    public String shiftJoin(List<Integer> indexes) {
        return "ARRAY JOIN [" + indexes.stream().map(String::valueOf).collect(Collectors.joining(", ")) + "] AS __k";
    }
}

package ai.octryx.capisco.appbuilder.chart.sql;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.stream.Collectors;

/**
 * PostgreSQL (Capisco's own data). With a zone the time field is read as {@code timestamptz} and converted to local
 * time ({@code AT TIME ZONE}); 5 and 15 minutes are computed from the hour (no date_bin, so every version works);
 * percentiles are exact ({@code percentile_cont}).
 */
public class PostgresDialect extends ChartDialect {

    @Override
    public String name() {
        return "postgresql";
    }

    @Override
    public boolean approximateQuantiles() {
        return false;
    }

    @Override
    public String timestamp(Instant t) {
        return "TIMESTAMPTZ '" + LITERAL_TIME.format(t) + "+00'";
    }

    @Override
    public String local(String column, String zone) {
        return zone == null ? column : "(" + column + " AT TIME ZONE '" + zone + "')";
    }

    @Override
    public String shifted(String local, Offset offset) {
        String unit = offset.unit() == ChronoUnit.DAYS ? "days" : offset.unit() == ChronoUnit.MONTHS ? "months" : "years";
        return "(" + local + " + INTERVAL '" + offset.amount() + " " + unit + "')";
    }

    @Override
    public String bucket(String local, Grain grain) {
        return switch (grain) {
            case FIVE_MINUTES, FIFTEEN_MINUTES -> "(date_trunc('hour', " + local + ") + FLOOR(EXTRACT(MINUTE FROM " + local
                    + ") / " + grain.amount + ") * INTERVAL '" + grain.amount + " minutes')";
            default -> "date_trunc('" + grain.wire + "', " + local + ")";
        };
    }

    @Override
    public String format(String bucket) {
        return "to_char(" + bucket + ", 'YYYY-MM-DD\"T\"HH24:MI:SS')";
    }

    @Override
    protected String quantile(double q, String argument) {
        return "percentile_cont(" + q + ") WITHIN GROUP (ORDER BY " + argument + ")";
    }

    @Override
    public String toText(String expression) {
        return "CAST(" + expression + " AS TEXT)";
    }

    @Override
    public String toDouble(String expression) {
        return "CAST(" + expression + " AS DOUBLE PRECISION)";
    }

    @Override
    public String shiftJoin(List<Integer> indexes) {
        return "CROSS JOIN (VALUES " + indexes.stream().map(i -> "(" + i + ")").collect(Collectors.joining(", "))
                + ") AS __s(__k)";
    }
}

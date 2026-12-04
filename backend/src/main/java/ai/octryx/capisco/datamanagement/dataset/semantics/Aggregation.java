package ai.octryx.capisco.datamanagement.dataset.semantics;

import java.util.Locale;

/**
 * The aggregates a chart or a dataset metric may use - a fixed list, so no function name ever comes from a request.
 *
 * <p>How each one is written per database is the dialect's business ({@code appbuilder.chart.sql.ChartDialect}).
 */
public enum Aggregation {
    SUM(false, true, null),
    AVG(false, true, null),
    COUNT(true, false, null),
    COUNT_DISTINCT(true, false, null),
    MIN(false, false, null),
    MAX(false, false, null),
    MEDIAN(false, true, 0.5),
    P90(false, true, 0.9),
    P95(false, true, 0.95),
    P99(false, true, 0.99);

    /** A count: the only aggregates allowed over a personal field (a count cannot carry the value it counts). */
    public final boolean counts;
    /** Needs a number field. MIN/MAX take numbers and times. */
    public final boolean numeric;
    /** The quantile for MEDIAN / Pxx, else null. */
    public final Double quantile;

    Aggregation(boolean counts, boolean numeric, Double quantile) {
        this.counts = counts;
        this.numeric = numeric;
        this.quantile = quantile;
    }

    public String wire() {
        return name().toLowerCase(Locale.ROOT);
    }

    public static Aggregation parse(String text) {
        if (text != null) {
            for (Aggregation a : values()) {
                if (a.wire().equals(text.trim().toLowerCase(Locale.ROOT))) {
                    return a;
                }
            }
        }
        throw new IllegalArgumentException("Unknown aggregate '" + text
                + "' (sum, avg, count, count_distinct, min, max, median, p90, p95, p99).");
    }

    /** May this aggregate run over a field of this type and privacy? Null = allowed, else why not. */
    public String refusal(FieldType type, boolean personal) {
        if (personal && !counts) {
            return "a personal field can only be counted (count, count_distinct)";
        }
        if (numeric && type != FieldType.NUMBER) {
            return wire() + " needs a number field";
        }
        if ((this == MIN || this == MAX) && type != FieldType.NUMBER && type != FieldType.TIME) {
            return wire() + " needs a number or time field";
        }
        return null;
    }
}

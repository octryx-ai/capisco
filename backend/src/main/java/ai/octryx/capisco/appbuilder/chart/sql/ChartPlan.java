package ai.octryx.capisco.appbuilder.chart.sql;

import ai.octryx.capisco.datamanagement.dataset.semantics.Condition;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression;

import java.time.ZoneId;
import java.util.List;

/**
 * A chart spec after {@link ChartPlanner}: names resolved to dataset fields or metrics, values typed, the time range
 * resolved to instants and the analysis checked, so nothing the compiler reads comes unchecked from a request.
 *
 * @param zone     the zone of the time range and the fill grid (UTC when the spec names none)
 * @param sqlZone  the zone the SQL converts to, null when the spec names none (the database's own then)
 * @param shifts   the offsets of comparison and band, index i+1 = shift index {@code __k}; empty = no shift join
 */
public record ChartPlan(DatasetSemantics dataset, ChartDialect dialect, ZoneId zone, String sqlZone,
                        List<Metric> metrics, X x, List<DatasetSemantics.Field> groupBy, SeriesLimit seriesLimit,
                        List<Condition> filters, Range range, List<Sort> sort, int rowLimit,
                        List<Offset> shifts, Comparison comparison, Rolling rolling, Contribution contribution,
                        Fill fill, Band band, Drill drill, CrossFilter crossFilter) {

    /**
     * The page's cross-filters on this chart (spec {@code crossFilter: true}); null when the spec does not take them.
     *
     * @param applied fields the chart is narrowed on (their conditions are in {@code filters}, a time range on the
     *                chart's own range field replaces {@code range})
     * @param ignored cross-filter fields the dataset does not have
     */
    public record CrossFilter(List<String> applied, List<String> ignored) {
    }

    /** @param sqlAlias the column name in the statement ({@code __m1}); {@code id} is the name in the answer */
    public record Metric(String id, String sqlAlias, String label, String format, MetricExpression.Node expression) {
    }

    /** @param grain null for a category axis */
    public record X(DatasetSemantics.Field field, Grain grain) {
        public boolean time() {
            return grain != null;
        }
    }

    public record SeriesLimit(int count, Metric metric, boolean other, String otherLabel) {
    }

    public record Range(DatasetSemantics.Field field, TimeWindow window) {
    }

    /** @param by "x", a groupBy field name or a metric id */
    public record Sort(String by, boolean desc) {
    }

    public enum Output { ACTUAL, DIFFERENCE, PERCENT, RATIO }

    public record Comparison(List<Offset> offsets, Output output) {
    }

    public enum RollingType { MEAN, SUM, STD, CUMSUM }

    public record Rolling(RollingType type, int window) {
    }

    /** @param row true = share of the x total, false = share of the series total */
    public record Contribution(boolean row) {
    }

    public enum Fill { ZERO, NULL, PREVIOUS }

    /** @param low / high quantiles, or null for min / max */
    public record Band(int weeks, Double low, Double high) {
    }

    public record Drill(List<DatasetSemantics.Field> columns, int limit) {
    }

    /** The shift index of an offset (1-based), -1 when it is not shifted. */
    public int shiftIndex(Offset offset) {
        for (int i = 0; i < shifts.size(); i++) {
            if (shifts.get(i).sameShift(offset)) {
                return i + 1;
            }
        }
        return -1;
    }

    public boolean shifted() {
        return !shifts.isEmpty();
    }

    /** The same plan, written by another dialect (the qualified variant of {@link ChartCompiler#pageSql}). */
    public ChartPlan withDialect(ChartDialect other) {
        return new ChartPlan(dataset, other, zone, sqlZone, metrics, x, groupBy, seriesLimit, filters, range, sort, rowLimit,
                shifts, comparison, rolling, contribution, fill, band, drill, crossFilter);
    }
}

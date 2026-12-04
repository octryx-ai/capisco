package ai.octryx.capisco.appbuilder.chart.sql;

import ai.octryx.capisco.appbuilder.chart.spec.ChartSpec;
import ai.octryx.capisco.datamanagement.dataset.semantics.Aggregation;
import ai.octryx.capisco.datamanagement.dataset.semantics.Condition;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.FieldType;
import ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression;
import ai.octryx.capisco.datamanagement.dataset.semantics.PersonalFieldException;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Checks a chart spec against its dataset and the page values and turns it into a {@link ChartPlan}. Fail-closed: an
 * unknown field, metric, function, grain or option, a value of the wrong type, a personal field anywhere but inside a
 * count, a combination of analyses without a clear meaning - each is an IllegalArgumentException that says which.
 */
public final class ChartPlanner {

    public static final int MAX_ROWS = 20_000;
    public static final int DEFAULT_ROWS = 10_000;
    private static final Pattern METRIC_ID = Pattern.compile("[a-z][a-z0-9_]{0,39}");
    private static final Pattern ZONE = Pattern.compile("[A-Za-z_]+(/[A-Za-z0-9_+-]+){0,2}|UTC");
    /** A cross-filter page value: {@code cf.<field>}. Sub-keys such as {@code cf.x.from} are not one. */
    public static final Pattern CROSS_FILTER_KEY = Pattern.compile("cf\\.([A-Za-z_][A-Za-z0-9_]{0,99})");
    public static final int MAX_CROSS_FILTERS = 20;

    private ChartPlanner() {
    }

    public static ChartPlan plan(ChartSpec spec, DatasetSemantics ds, Map<String, Object> values, Instant now) {
        return plan(spec, ds, values, now, false);
    }

    /**
     * @param check for the page check: no page values exist there, so a required page value that is missing drops its
     *              filter instead of refusing the chart - everything else is checked as at run time
     */
    public static ChartPlan plan(ChartSpec spec, DatasetSemantics ds, Map<String, Object> values, Instant now, boolean check) {
        Map<String, Object> page = values == null ? Map.of() : values;
        if (spec.version() != null && spec.version() != 1) {
            throw refused("unknown version " + spec.version());
        }
        if (ds.relation() == null) {
            throw refused("the dataset names no table or query");
        }
        ChartDialect dialect = ChartDialect.ofDriver(ds.driverClass());
        if (dialect == null) {
            throw refused(ds.driverClass() == null ? "the dataset reads several data sources (charts need one)"
                    : "charts run on ClickHouse, PostgreSQL and Trino, not on " + ds.driverClass());
        }
        String sqlZone = zone(spec.timeZone());
        ZoneId zone = sqlZone == null ? ZoneOffset.UTC : ZoneId.of(sqlZone);

        List<ChartPlan.Metric> metrics = metrics(spec.metrics(), ds, zone);
        ChartPlan.X x = x(spec.x(), ds);
        List<DatasetSemantics.Field> groupBy = groupBy(spec.groupBy(), ds, x);
        ChartPlan.SeriesLimit limit = seriesLimit(spec.seriesLimit(), metrics, groupBy, x);
        List<Condition> filters = ChartFilterPlanner.filters(spec.filters(), ds, page, zone, check);
        ChartPlan.Range range = ChartFilterPlanner.range(spec.time(), ds, x, page, now, zone);
        ChartFilterPlanner.CrossFilters cross = Boolean.TRUE.equals(spec.crossFilter())
                ? ChartFilterPlanner.crossFilters(ds, page, now, zone, range) : null;
        if (cross != null) {
            List<Condition> all = new ArrayList<>(filters);
            all.addAll(cross.conditions());
            filters = List.copyOf(all);
            if (cross.range() != null) {
                range = cross.range();
            }
        }
        List<ChartPlan.Sort> sort = sort(spec.sort(), metrics, groupBy, x);
        int rows = spec.rowLimit() == null ? DEFAULT_ROWS : spec.rowLimit();
        if (rows < 1 || rows > MAX_ROWS) {
            throw refused("rowLimit is 1 to " + MAX_ROWS);
        }

        ChartSpec.Analysis a = spec.analysis() == null ? new ChartSpec.Analysis(null, null, null, null, null) : spec.analysis();
        ChartPlan.Comparison comparison = ChartAnalysisPlanner.comparison(a.comparison(), range);
        ChartPlan.Rolling rolling = ChartAnalysisPlanner.rolling(a.rolling(), x);
        ChartPlan.Band band = ChartAnalysisPlanner.band(a.band(), x, range);
        ChartPlan.Fill fill = ChartAnalysisPlanner.fill(a.fill(), x, range);
        ChartPlan.Contribution contribution = ChartAnalysisPlanner.contribution(a.contribution(), comparison, rolling, band);
        List<Offset> shifts = new ArrayList<>();
        if (comparison != null) {
            comparison.offsets().forEach(o -> add(shifts, o));
        }
        if (band != null) {
            for (int w = 1; w <= band.weeks(); w++) {
                add(shifts, Offset.weeks(w));
            }
        }
        if (metrics.size() * (shifts.size() + 1) > 120) {
            throw refused("too many metrics for this many comparisons - at most 120 aggregates");
        }
        ChartPlan.Drill drill = drill(spec.drill(), ds);
        return new ChartPlan(ds, dialect, zone, sqlZone, metrics, x, groupBy, limit, filters, range, sort, rows,
                List.copyOf(shifts), comparison, rolling, contribution, fill, band, drill,
                cross == null ? null : cross.report());
    }

    private static void add(List<Offset> shifts, Offset o) {
        if (shifts.stream().noneMatch(s -> s.sameShift(o))) {
            shifts.add(o);
        }
    }

    private static String zone(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String z = raw.trim();
        try {
            // only region ids: a literal written into SQL must be a name the JDK knows, never free text
            if (!ZONE.matcher(z).matches() || !ZoneId.getAvailableZoneIds().contains(z) && !z.equals("UTC")) {
                throw new DateTimeException(z);
            }
            ZoneId.of(z);
            return z;
        } catch (DateTimeException e) {
            throw refused("unknown time zone '" + raw + "'");
        }
    }

    private static List<ChartPlan.Metric> metrics(List<ChartSpec.MetricSpec> specs, DatasetSemantics ds, ZoneId zone) {
        if (specs == null || specs.isEmpty() || specs.size() > 20) {
            throw refused("a chart has 1 to 20 metrics");
        }
        List<ChartPlan.Metric> out = new ArrayList<>();
        Set<String> ids = new HashSet<>();
        for (int i = 0; i < specs.size(); i++) {
            ChartSpec.MetricSpec m = specs.get(i);
            // without an id: the saved metric's name where it is one, else m1, m2 ...
            String id = m.id() != null && !m.id().isBlank() ? m.id().trim()
                    : m.metric() != null && METRIC_ID.matcher(m.metric()).matches() && !m.metric().contains("__")
                    ? m.metric() : "m" + (i + 1);
            if (!METRIC_ID.matcher(id).matches() || id.contains("__")) {
                throw refused("metric id '" + id + "' must be lower case letters, digits and single _");
            }
            if (ds.fields().containsKey(id) || !ids.add(id)) {
                throw refused("metric id '" + id + "' is used twice or names a field");
            }
            MetricExpression.Node node;
            String label;
            String format;
            if (m.metric() != null) {
                if (m.aggregate() != null || m.column() != null) {
                    throw refused("metric '" + id + "': either metric or aggregate/column");
                }
                DatasetSemantics.Metric saved = ds.metrics().get(m.metric());
                if (saved == null) {
                    throw refused("unknown metric '" + m.metric() + "'");
                }
                if (!saved.usable()) {
                    throw refused("metric '" + m.metric() + "' cannot be used: " + saved.error());
                }
                node = saved.expression();
                label = saved.label();
                format = saved.format();
            } else {
                Aggregation agg = Aggregation.parse(m.aggregate());
                if (m.column() == null && agg != Aggregation.COUNT) {
                    throw refused("metric '" + id + "': " + agg.wire() + " needs a column");
                }
                node = MetricExpression.check(new MetricExpression.Agg(agg, m.column(), null), ds::field, zone);
                label = m.column() == null ? "count" : agg.wire() + " " + ds.require(m.column()).label();
                format = null;
            }
            if (m.label() != null && !m.label().isBlank()) {
                label = cut(m.label(), 200);
            }
            if (m.format() != null) {
                if (!DatasetSemantics.FORMAT.matcher(m.format()).matches()) {
                    throw refused("format of '" + id + "' is a short hint like integer, decimal:2, percent");
                }
                format = m.format();
            }
            out.add(new ChartPlan.Metric(id, "__m" + (i + 1), label, format, node));
        }
        return List.copyOf(out);
    }

    private static ChartPlan.X x(ChartSpec.Axis axis, DatasetSemantics ds) {
        if (axis == null) {
            return null;
        }
        DatasetSemantics.Field f = dimension(ds, axis.column(), "x");
        if (axis.grain() != null) {
            if (f.type() != FieldType.TIME) {
                throw refused("a grain needs a time field on x, '" + f.name() + "' is " + f.type().wire());
            }
            return new ChartPlan.X(f, Grain.parse(axis.grain()));
        }
        if (f.type() == FieldType.TIME) {
            throw refused("a time field on x needs a grain");
        }
        return new ChartPlan.X(f, null);
    }

    private static List<DatasetSemantics.Field> groupBy(List<String> names, DatasetSemantics ds, ChartPlan.X x) {
        if (names == null || names.isEmpty()) {
            return List.of();
        }
        if (names.size() > 3) {
            throw refused("at most 3 groupBy fields");
        }
        List<DatasetSemantics.Field> out = new ArrayList<>();
        for (String n : names) {
            DatasetSemantics.Field f = dimension(ds, n, "groupBy");
            if (f.type() == FieldType.TIME) {
                throw refused("a time field is grouped on x with a grain, not in groupBy: " + n);
            }
            if (out.contains(f) || x != null && x.field().equals(f)) {
                throw refused("'" + n + "' is grouped twice");
            }
            out.add(f);
        }
        return List.copyOf(out);
    }

    /** A field used as an axis or a group: known, and not personal - a personal value is only ever counted. */
    private static DatasetSemantics.Field dimension(DatasetSemantics ds, String name, String where) {
        DatasetSemantics.Field f = ds.require(name);
        if (f.personal()) {
            throw new PersonalFieldException(f, "The chart was refused: the personal field '" + name + "' cannot be used as "
                    + where + " - it can only be counted.");
        }
        return f;
    }

    private static ChartPlan.SeriesLimit seriesLimit(ChartSpec.SeriesLimit s, List<ChartPlan.Metric> metrics,
                                                     List<DatasetSemantics.Field> groupBy, ChartPlan.X x) {
        if (s == null) {
            return null;
        }
        if (groupBy.isEmpty() && (x == null || x.time())) {
            throw refused("seriesLimit needs groupBy fields or a category on x");
        }
        int count = s.count() == null ? 10 : s.count();
        if (count < 1 || count > 50) {
            throw refused("seriesLimit count is 1 to 50");
        }
        ChartPlan.Metric by = metrics.get(0);
        if (s.metric() != null) {
            by = metrics.stream().filter(m -> m.id().equals(s.metric())).findFirst()
                    .orElseThrow(() -> refused("seriesLimit names the unknown metric '" + s.metric() + "'"));
        }
        String rest = s.rest() == null ? "other" : s.rest();
        if (!rest.equals("other") && !rest.equals("drop")) {
            throw refused("seriesLimit rest is other or drop");
        }
        String label = s.otherLabel() == null || s.otherLabel().isBlank() ? "Other" : cut(s.otherLabel(), 100);
        return new ChartPlan.SeriesLimit(count, by, rest.equals("other"), label);
    }

    private static List<ChartPlan.Sort> sort(List<ChartSpec.SortSpec> specs, List<ChartPlan.Metric> metrics,
                                             List<DatasetSemantics.Field> groupBy, ChartPlan.X x) {
        List<ChartPlan.Sort> out = new ArrayList<>();
        if (specs == null || specs.isEmpty()) {
            if (x != null && x.time()) {
                out.add(new ChartPlan.Sort("x", false));
            } else {
                out.add(new ChartPlan.Sort(metrics.get(0).id(), true));
            }
            return out;
        }
        if (specs.size() > 5) {
            throw refused("at most 5 sort keys");
        }
        for (ChartSpec.SortSpec s : specs) {
            String by = s.by() == null ? "" : s.by();
            boolean known = by.equals("x") && x != null || groupBy.stream().anyMatch(f -> f.name().equals(by))
                    || metrics.stream().anyMatch(m -> m.id().equals(by));
            if (!known) {
                throw refused("cannot sort by '" + by + "' (x, a groupBy field or a metric id)");
            }
            out.add(new ChartPlan.Sort(by, Boolean.TRUE.equals(s.desc())));
        }
        return List.copyOf(out);
    }

    private static ChartPlan.Drill drill(ChartSpec.Drill d, DatasetSemantics ds) {
        int limit = d == null || d.limit() == null ? 100 : d.limit();
        if (limit < 1 || limit > 500) {
            throw refused("drill limit is 1 to 500");
        }
        List<DatasetSemantics.Field> columns = new ArrayList<>();
        if (d == null || d.columns() == null || d.columns().isEmpty()) {
            ds.fields().values().stream().limit(50).forEach(columns::add);
        } else {
            if (d.columns().size() > 50) {
                throw refused("at most 50 drill columns");
            }
            for (String c : d.columns()) {
                DatasetSemantics.Field f = ds.require(c);
                if (!columns.contains(f)) {
                    columns.add(f);
                }
            }
        }
        return new ChartPlan.Drill(List.copyOf(columns), limit);
    }

    private static String cut(String text, int max) {
        String t = text.strip();
        return t.length() > max ? t.substring(0, max) : t;
    }

    public static IllegalArgumentException refused(String why) {
        return new IllegalArgumentException("The chart was refused: " + why + ".");
    }
}

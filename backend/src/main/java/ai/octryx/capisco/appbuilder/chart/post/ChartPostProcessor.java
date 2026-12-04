package ai.octryx.capisco.appbuilder.chart.post;

import ai.octryx.capisco.appbuilder.chart.sql.ChartCompiler;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlan;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlanner;
import ai.octryx.capisco.appbuilder.chart.sql.Grain;
import ai.octryx.capisco.appbuilder.chart.sql.Offset;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * What happens after the SQL, on the small aggregated result: the steps that need the series as a whole
 * and would need a second SQL stage - which the tenant filter does not allow (see ChartCompiler).
 *
 * <p>Order: rename to the answer's names, fill missing buckets, rolling / cumulative (on the filled series, the shifted
 * history included), comparison output, band statistics, drop the history columns, sort.
 */
public final class ChartPostProcessor {

    static final DateTimeFormatter LOCAL = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");
    /** Filling never makes more points than an answer may have. */
    static final int MAX_POINTS = ChartPlanner.MAX_ROWS;

    private ChartPostProcessor() {
    }

    public static ChartResult apply(ChartPlan p, List<Map<String, Object>> sqlRows, long executionMs) {
        boolean truncated = sqlRows.size() > p.rowLimit();
        List<Map<String, Object>> rows = rename(p, truncated ? sqlRows.subList(0, p.rowLimit()) : sqlRows);
        List<String> values = valueColumns(p);
        if (p.fill() != null) {
            rows = fill(p, rows, values);
        }
        if (p.rolling() != null) {
            roll(p, rows, values);
        }
        if (p.comparison() != null) {
            compare(p, rows);
        }
        if (p.band() != null) {
            band(p, rows);
        }
        if (p.shifted()) {
            for (Map<String, Object> r : rows) {
                r.keySet().removeIf(k -> k.matches(".*__s\\d+"));
            }
        }
        sort(p, rows);
        return new ChartResult(ChartResultShape.columns(p), rows, rows.size(), truncated, executionMs, ChartResultShape.range(p),
                p.crossFilter() == null ? null : new ChartResult.CrossFilter(p.crossFilter().applied(), p.crossFilter().ignored()));
    }

    private static List<Map<String, Object>> rename(ChartPlan p, List<Map<String, Object>> rows) {
        Map<String, String> names = ChartCompiler.names(p);
        List<Map<String, Object>> out = new ArrayList<>(rows.size());
        for (Map<String, Object> row : rows) {
            Map<String, Object> r = new LinkedHashMap<>();
            names.forEach((sql, name) -> r.put(name, ChartCompiler.value(row, sql)));
            out.add(r);
        }
        return out;
    }

    /** The metric columns and their shifted history - what fill and rolling work on. */
    private static List<String> valueColumns(ChartPlan p) {
        List<String> out = new ArrayList<>();
        for (ChartPlan.Metric m : p.metrics()) {
            out.add(m.id());
            for (int k = 1; k <= p.shifts().size(); k++) {
                out.add(m.id() + "__s" + k);
            }
        }
        return out;
    }

    private static List<Object> seriesKey(ChartPlan p, Map<String, Object> row) {
        List<Object> key = new ArrayList<>();
        p.groupBy().forEach(g -> key.add(row.get(g.name())));
        return key;
    }

    /**
     * Every series gets every bucket of the range; a missing one is added, an empty value replaced - with 0, null, or
     * the series' previous value.
     */
    static List<Map<String, Object>> fill(ChartPlan p, List<Map<String, Object>> rows, List<String> values) {
        String x = p.x().field().name();
        Grain grain = p.x().grain();
        List<String> grid = new ArrayList<>();
        LocalDateTime end = p.range().window().to().atZone(p.zone()).toLocalDateTime();
        for (LocalDateTime b = grain.truncate(p.range().window().from().atZone(p.zone()).toLocalDateTime()); b.isBefore(end);
             b = grain.next(b)) {
            grid.add(LOCAL.format(b));
            if (grid.size() > MAX_POINTS) {
                throw ChartPlanner.refused("filling would make more than " + MAX_POINTS + " points - choose a coarser grain");
            }
        }
        Map<List<Object>, Map<String, Map<String, Object>>> bySeries = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) {
            bySeries.computeIfAbsent(seriesKey(p, r), k -> new HashMap<>()).put(String.valueOf(r.get(x)), r);
        }
        if (bySeries.isEmpty() && p.groupBy().isEmpty()) {
            bySeries.put(List.of(), new HashMap<>());
        }
        if ((long) bySeries.size() * grid.size() > MAX_POINTS) {
            throw ChartPlanner.refused("filling would make more than " + MAX_POINTS + " points - fewer series or a coarser grain");
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map.Entry<List<Object>, Map<String, Map<String, Object>>> s : bySeries.entrySet()) {
            Map<String, Object> previous = new HashMap<>();
            java.util.Set<String> placed = new java.util.HashSet<>();
            for (String bucket : grid) {
                Map<String, Object> r = s.getValue().get(bucket);
                if (r == null) {
                    r = new LinkedHashMap<>();
                    r.put(x, bucket);
                    for (int i = 0; i < p.groupBy().size(); i++) {
                        r.put(p.groupBy().get(i).name(), s.getKey().get(i));
                    }
                    for (String v : values) {
                        r.put(v, null);
                    }
                }
                placed.add(bucket);
                for (String v : values) {
                    Object value = r.get(v);
                    if (value == null) {
                        r.put(v, switch (p.fill()) {
                            case ZERO -> 0;
                            case NULL -> null;
                            case PREVIOUS -> previous.get(v);
                        });
                    } else {
                        previous.put(v, value);
                    }
                }
                out.add(r);
            }
            // rows outside the grid (a database bucketing in another zone) are kept, not dropped
            s.getValue().forEach((bucket, r) -> {
                if (!placed.contains(bucket)) {
                    out.add(r);
                }
            });
        }
        return out;
    }

    /** Rolling mean / sum / std over the last N points, or the running sum - per series, in time order. */
    static void roll(ChartPlan p, List<Map<String, Object>> rows, List<String> values) {
        String x = p.x().field().name();
        Map<List<Object>, List<Map<String, Object>>> bySeries = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) {
            bySeries.computeIfAbsent(seriesKey(p, r), k -> new ArrayList<>()).add(r);
        }
        ChartPlan.Rolling rolling = p.rolling();
        for (List<Map<String, Object>> series : bySeries.values()) {
            series.sort(Comparator.comparing(r -> String.valueOf(r.get(x))));
            for (String v : values) {
                List<Double> raw = series.stream().map(r -> Stats.number(r.get(v))).toList();
                double running = 0;
                for (int i = 0; i < series.size(); i++) {
                    Double result;
                    if (rolling.type() == ChartPlan.RollingType.CUMSUM) {
                        if (raw.get(i) != null) {
                            running += raw.get(i);
                        }
                        result = raw.get(i) == null ? null : running;
                    } else {
                        List<Double> window = raw.subList(Math.max(0, i - rolling.window() + 1), i + 1);
                        result = switch (rolling.type()) {
                            case MEAN -> Stats.mean(window);
                            case SUM -> Stats.sum(window);
                            case STD -> Stats.std(window);
                            case CUMSUM -> throw new IllegalStateException();
                        };
                    }
                    series.get(i).put(v, result);
                }
            }
        }
    }

    /** The comparison columns from a metric and its shifted value: earlier value, difference, change or ratio. */
    static void compare(ChartPlan p, List<Map<String, Object>> rows) {
        ChartPlan.Comparison c = p.comparison();
        for (Map<String, Object> r : rows) {
            for (ChartPlan.Metric m : p.metrics()) {
                Double now = Stats.number(r.get(m.id()));
                for (Offset o : c.offsets()) {
                    Object prevRaw = r.get(m.id() + "__s" + p.shiftIndex(o));
                    Double prev = Stats.number(prevRaw);
                    String name = compareName(m, o, c.output());
                    r.put(name, switch (c.output()) {
                        case ACTUAL -> prevRaw;
                        case DIFFERENCE -> now == null || prev == null ? null : Stats.finite(now - prev);
                        case PERCENT -> now == null || prev == null || prev == 0 ? null : Stats.finite((now - prev) / prev);
                        case RATIO -> now == null || prev == null || prev == 0 ? null : Stats.finite(now / prev);
                    });
                }
            }
        }
    }

    static String compareName(ChartPlan.Metric m, Offset o, ChartPlan.Output output) {
        String kind = switch (output) {
            case ACTUAL -> "prev";
            case DIFFERENCE -> "diff";
            case PERCENT -> "pct";
            case RATIO -> "ratio";
        };
        return m.id() + "__" + kind + "_" + o.key();
    }

    /** Low and high of the same bucket in the band's earlier weeks: min/max or the two quantiles. */
    static void band(ChartPlan p, List<Map<String, Object>> rows) {
        ChartPlan.Band b = p.band();
        for (Map<String, Object> r : rows) {
            for (ChartPlan.Metric m : p.metrics()) {
                List<Double> history = new ArrayList<>();
                for (int w = 1; w <= b.weeks(); w++) {
                    history.add(Stats.number(r.get(m.id() + "__s" + p.shiftIndex(Offset.weeks(w)))));
                }
                r.put(m.id() + "__band_lo", b.low() == null ? Stats.min(history) : Stats.quantile(history, b.low()));
                r.put(m.id() + "__band_hi", b.high() == null ? Stats.max(history) : Stats.quantile(history, b.high()));
            }
        }
    }

    /** The plan's order; text compares as text, numbers as numbers, empty values last. */
    static void sort(ChartPlan p, List<Map<String, Object>> rows) {
        Comparator<Map<String, Object>> order = null;
        for (ChartPlan.Sort s : p.sort()) {
            String key = s.by().equals("x") ? p.x().field().name() : s.by();
            Comparator<Map<String, Object>> c = (a, b) -> compareValues(a.get(key), b.get(key), s.desc());
            order = order == null ? c : order.thenComparing(c);
        }
        if (order != null) {
            rows.sort(order);
        }
    }

    private static int compareValues(Object a, Object b, boolean desc) {
        if (a == null || b == null) {
            return a == null && b == null ? 0 : a == null ? 1 : -1;
        }
        Double x = Stats.number(a);
        Double y = Stats.number(b);
        int c = x != null && y != null ? Double.compare(x, y) : String.valueOf(a).compareTo(String.valueOf(b));
        return desc ? -c : c;
    }
}

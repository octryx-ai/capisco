package ai.octryx.capisco.appbuilder.chart.sql;

import ai.octryx.capisco.appbuilder.chart.spec.ChartSpec;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static ai.octryx.capisco.appbuilder.chart.sql.ChartPlanner.refused;

/** Plans the analyses of a chart: time comparison, rolling window, weekly band, gap fill and contribution. */
final class ChartAnalysisPlanner {

    private ChartAnalysisPlanner() {
    }

    static ChartPlan.Contribution contribution(ChartSpec.Contribution c, ChartPlan.Comparison comparison,
                                              ChartPlan.Rolling rolling, ChartPlan.Band band) {
        if (c == null) {
            return null;
        }
        if (comparison != null || rolling != null || band != null) {
            throw refused("contribution cannot be combined with comparison, rolling or band");
        }
        String o = c.orientation() == null ? "row" : c.orientation();
        if (!o.equals("row") && !o.equals("column")) {
            throw refused("contribution orientation is row or column");
        }
        return new ChartPlan.Contribution(o.equals("row"));
    }

    static ChartPlan.Comparison comparison(ChartSpec.Comparison c, ChartPlan.Range range) {
        if (c == null) {
            return null;
        }
        if (range == null) {
            throw refused("a time comparison needs a time range");
        }
        if (c.offsets() == null || c.offsets().isEmpty() || c.offsets().size() > 3) {
            throw refused("a comparison has 1 to 3 offsets");
        }
        List<Offset> offsets = new ArrayList<>();
        for (String o : c.offsets()) {
            Offset parsed = Offset.parse(o);
            if (offsets.stream().anyMatch(p -> p.sameShift(parsed))) {
                throw refused("the offset '" + o + "' is given twice");
            }
            offsets.add(parsed);
        }
        String out = c.output() == null ? "actual" : c.output().toLowerCase(Locale.ROOT);
        ChartPlan.Output output = switch (out) {
            case "actual" -> ChartPlan.Output.ACTUAL;
            case "difference" -> ChartPlan.Output.DIFFERENCE;
            case "percent" -> ChartPlan.Output.PERCENT;
            case "ratio" -> ChartPlan.Output.RATIO;
            default -> throw refused("comparison output is actual, difference, percent or ratio");
        };
        return new ChartPlan.Comparison(List.copyOf(offsets), output);
    }

    static ChartPlan.Rolling rolling(ChartSpec.Rolling r, ChartPlan.X x) {
        if (r == null) {
            return null;
        }
        if (x == null || !x.time()) {
            throw refused("rolling needs a time x");
        }
        ChartPlan.RollingType type;
        try {
            type = ChartPlan.RollingType.valueOf(r.type() == null ? "" : r.type().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw refused("rolling type is mean, sum, std or cumsum");
        }
        int window = r.window() == null ? 0 : r.window();
        if (type != ChartPlan.RollingType.CUMSUM && (window < 2 || window > 366)) {
            throw refused("rolling window is 2 to 366 points");
        }
        return new ChartPlan.Rolling(type, window);
    }

    static ChartPlan.Band band(ChartSpec.Band b, ChartPlan.X x, ChartPlan.Range range) {
        if (b == null) {
            return null;
        }
        if (x == null || !x.time() || !x.grain().withinWeek()) {
            throw refused("the band needs a time x with a grain up to week");
        }
        if (range == null) {
            throw refused("the band needs a time range");
        }
        int weeks = b.weeks() == null ? 4 : b.weeks();
        if (weeks < 1 || weeks > 12) {
            throw refused("the band takes 1 to 12 weeks");
        }
        String stat = b.stat() == null ? "minmax" : b.stat();
        if (stat.equals("minmax")) {
            if (b.quantiles() != null) {
                throw refused("quantiles belong to stat quantiles");
            }
            return new ChartPlan.Band(weeks, null, null);
        }
        if (!stat.equals("quantiles")) {
            throw refused("band stat is minmax or quantiles");
        }
        List<Double> q = b.quantiles() == null ? List.of(0.1, 0.9) : b.quantiles();
        if (q.size() != 2 || q.get(0) == null || q.get(1) == null || q.get(0) < 0 || q.get(1) > 1 || q.get(0) >= q.get(1)) {
            throw refused("band quantiles are two values 0..1, the lower first");
        }
        return new ChartPlan.Band(weeks, q.get(0), q.get(1));
    }

    static ChartPlan.Fill fill(String fill, ChartPlan.X x, ChartPlan.Range range) {
        if (fill == null) {
            return null;
        }
        if (x == null || !x.time() || range == null) {
            throw refused("fill needs a time x and a time range");
        }
        return switch (fill.toLowerCase(Locale.ROOT)) {
            case "zero" -> ChartPlan.Fill.ZERO;
            case "null" -> ChartPlan.Fill.NULL;
            case "previous" -> ChartPlan.Fill.PREVIOUS;
            default -> throw refused("fill is zero, null or previous");
        };
    }
}

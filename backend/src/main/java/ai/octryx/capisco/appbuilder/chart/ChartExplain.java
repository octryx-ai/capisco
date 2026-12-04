package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.appbuilder.chart.sql.ChartCompiler;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlan;
import ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** "View SQL": the compiled statements of a plan with notes on what the execution path adds. */
final class ChartExplain {

    private ChartExplain() {
    }

    static Map<String, Object> of(ChartPlan plan, ChartCompiler.Point point) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dialect", plan.dialect().name());
        out.put("sql", ChartCompiler.chartSql(plan, plan.seriesLimit() == null ? null : List.of()));
        out.put("seriesSql", plan.seriesLimit() == null ? null : ChartCompiler.seriesSql(plan));
        if (point != null) {
            out.put("drillSql", ChartCompiler.drillSql(plan, point, plan.seriesLimit() == null ? null : List.of()));
        }
        List<String> notes = new ArrayList<>();
        notes.add("The execution path adds the tenant, group RLS and user conditions to the top-level WHERE.");
        if (plan.seriesLimit() != null) {
            notes.add("Top N: seriesSql runs first; its series replace the empty ranking (1 = 0) in sql.");
        }
        if (plan.dialect().approximateQuantiles() && usesQuantiles(plan)) {
            notes.add("median and percentiles are approximations on " + plan.dialect().name() + ".");
        }
        if (plan.fill() != null || plan.rolling() != null || plan.band() != null || plan.comparison() != null) {
            notes.add("Fill, rolling, band statistics and comparison output are computed on the server after the SQL.");
        }
        // One statement with the answer's column names, the starting point of an SQL page query.
        String pageSql = ChartCompiler.pageSql(plan);
        out.put("pageSql", pageSql);
        if (pageSql == null) {
            notes.add("pageSql: a top N, a comparison or a band needs more than one statement - none is offered.");
        } else if (plan.fill() != null || plan.rolling() != null) {
            notes.add("pageSql: filling gaps and rolling values happen after the SQL; they are not in pageSql.");
        }
        out.put("notes", notes);
        return out;
    }

    private static boolean usesQuantiles(ChartPlan plan) {
        return plan.metrics().stream().anyMatch(m -> quantile(m.expression()));
    }

    private static boolean quantile(MetricExpression.Node n) {
        return switch (n) {
            case MetricExpression.Agg a -> a.aggregation().quantile != null;
            case MetricExpression.Bin b -> quantile(b.left()) || quantile(b.right());
            case MetricExpression.Neg g -> quantile(g.inner());
            default -> false;
        };
    }
}

package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.appbuilder.chart.sql.ChartDialect;
import ai.octryx.capisco.appbuilder.chart.sql.Grain;
import ai.octryx.capisco.datamanagement.dataset.semantics.Aggregation;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.FieldType;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * What the chart builder may offer for a dataset: each field with what it can be used for (a personal field: only
 * counted, tested for empty), the usable metrics, and what the dataset's engine can do. The same rules the planner
 * enforces - the builder shows them, the server holds them.
 */
final class ChartFields {

    private ChartFields() {
    }

    static Map<String, Object> view(DatasetSemantics s) {
        ChartDialect dialect = ChartDialect.ofDriver(s.driverClass());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("datasetId", s.datasetId());
        out.put("name", s.name());
        out.put("chartable", dialect != null && s.relation() != null);
        out.put("reason", s.relation() == null ? "The dataset names no table or query."
                : s.driverClass() == null ? "The dataset reads several data sources; charts need one."
                : dialect == null ? "Charts run on ClickHouse, PostgreSQL and Trino." : null);
        out.put("dialect", dialect == null ? null : dialect.name());
        out.put("defaultTimeColumn", s.defaultTimeColumn());
        List<Map<String, Object>> fields = new ArrayList<>();
        for (DatasetSemantics.Field f : s.fields().values()) {
            Map<String, Object> v = new LinkedHashMap<>();
            v.put("name", f.name());
            v.put("label", f.label());
            v.put("type", f.type().wire());
            v.put("personal", f.personal());
            // why: "privacy" (decided), "dataset" (marked there), "suggested" (undecided, looks personal)
            v.put("personalSource", f.personalSource());
            v.put("decision", f.decision());
            v.put("suggestion", f.suggestion());
            v.put("format", f.format());
            Map<String, Object> usage = new LinkedHashMap<>();
            usage.put("dimension", !f.personal() && f.type() != FieldType.TIME);
            usage.put("timeAxis", !f.personal() && f.type() == FieldType.TIME);
            usage.put("filterOps", filterOps(f));
            usage.put("aggregates", Arrays.stream(Aggregation.values())
                    .filter(a -> a.refusal(f.type(), f.personal()) == null).map(Aggregation::wire).toList());
            v.put("usage", usage);
            fields.add(v);
        }
        out.put("fields", fields);
        List<Map<String, Object>> metrics = new ArrayList<>();
        s.metrics().values().stream().filter(DatasetSemantics.Metric::usable).forEach(m -> {
            Map<String, Object> v = new LinkedHashMap<>();
            v.put("name", m.name());
            v.put("label", m.label());
            v.put("format", m.format());
            v.put("description", m.description());
            metrics.add(v);
        });
        out.put("metrics", metrics);
        Map<String, Object> caps = new LinkedHashMap<>();
        caps.put("grains", Arrays.stream(Grain.values()).map(g -> g.wire).toList());
        caps.put("approximateQuantiles", dialect != null && dialect.approximateQuantiles());
        caps.put("comparisonUnits", List.of("day", "week", "month", "year"));
        caps.put("rolling", List.of("mean", "sum", "std", "cumsum"));
        caps.put("fill", List.of("zero", "null", "previous"));
        caps.put("bandStats", List.of("minmax", "quantiles"));
        caps.put("maxRows", ai.octryx.capisco.appbuilder.chart.sql.ChartPlanner.MAX_ROWS);
        out.put("capabilities", caps);
        return out;
    }

    private static List<String> filterOps(DatasetSemantics.Field f) {
        if (f.personal()) {
            return List.of("is null", "is not null");
        }
        return switch (f.type()) {
            case TEXT -> List.of("=", "!=", "in", "not in", "like", ">", ">=", "<", "<=", "between", "is null", "is not null");
            case BOOLEAN -> List.of("=", "!=", "is null", "is not null");
            default -> List.of("=", "!=", "in", "not in", ">", ">=", "<", "<=", "between", "is null", "is not null");
        };
    }
}

package ai.octryx.capisco.appbuilder.chart;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.appbuilder.chart.spec.ChartSpec;
import ai.octryx.capisco.appbuilder.chart.sql.ChartCompiler;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlan;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlanner;
import ai.octryx.capisco.appbuilder.pagecheck.Finding;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemanticsService;
import ai.octryx.capisco.datamanagement.dataset.semantics.MetricExpression;
import ai.octryx.capisco.datamanagement.dataset.semantics.PersonalFieldException;
import ai.octryx.capisco.privacy.PageStatementSource;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Page check for chart queries: plans each {@code kind: chart} against its dataset as at run time, without page
 * values. Also hands the compiled statements to the privacy check as a {@link PageStatementSource}.
 */
@Service
public class ChartPageCheck implements PageStatementSource {

    private final DatasetSemanticsService semantics;
    private Clock clock = Clock.systemUTC();

    public ChartPageCheck(DatasetSemanticsService semantics) {
        this.semantics = semantics;
    }

    void setClock(Clock clock) {
        this.clock = clock;
    }

    /** One chart query of a layout, planned - or why it cannot be. */
    record Checked(int index, String name, Long datasetId, ChartPlan plan, Finding error) {
    }

    public List<Finding> check(JsonNode layout) {
        List<Finding> out = new ArrayList<>();
        for (Checked c : charts(layout)) {
            if (c.error() != null) {
                out.add(c.error());
                continue;
            }
            hints(c, out);
        }
        return out;
    }

    @Override
    public List<Statement> statements(JsonNode layout) {
        List<Statement> out = new ArrayList<>();
        for (Checked c : charts(layout)) {
            if (c.plan() == null) {
                continue;
            }
            ChartPlan p = c.plan();
            List<ChartCompiler.Series> top = p.seriesLimit() == null ? null : List.of();
            out.add(new Statement(c.name() + " (chart)", ChartCompiler.chartSql(p, top), c.datasetId(), ChartCompiler.names(p)));
            Map<String, Object> groups = new HashMap<>();
            p.groupBy().forEach(g -> groups.put(g.name(), null));
            Object x = p.x() == null ? null : p.x().time() ? "2000-01-01T00:00:00" : null;
            out.add(new Statement(c.name() + " (chart drill)", ChartCompiler.drillSql(p, new ChartCompiler.Point(x, groups), top),
                    c.datasetId(), Map.of()));
        }
        return out;
    }

    private List<Checked> charts(JsonNode layout) {
        List<Checked> out = new ArrayList<>();
        if (layout == null) {
            return out;
        }
        int i = 0;
        for (JsonNode q : layout.path("queries")) {
            int index = i++;
            if (!ChartQueryService.KIND.equals(q.path("kind").asText())) {
                continue;
            }
            String name = q.path("name").asText("#" + index);
            String id = q.path("datasetId").asText("").trim();
            if (!id.matches("\\d{1,18}")) {
                out.add(new Checked(index, name, null, null, error("chart.dataset", index, name,
                        "The chart query \"{{query}}\" names no dataset.", Map.of())));
                continue;
            }
            Long datasetId = Long.valueOf(id);
            try {
                DatasetSemantics ds = semantics.semantics(datasetId);
                ChartPlan plan = ChartPlanner.plan(ChartSpec.read(q.path("chart")), ds, Map.of(), clock.instant(), true);
                out.add(new Checked(index, name, datasetId, plan, null));
            } catch (EntityNotFoundException e) {
                out.add(new Checked(index, name, datasetId, null, error("chart.dataset", index, name,
                        "The chart query \"{{query}}\" names dataset {{datasetId}}, which does not exist.",
                        Map.of("datasetId", datasetId))));
            } catch (PersonalFieldException e) {
                out.add(new Checked(index, name, datasetId, null, error("chart.personal", index, name,
                        "The chart query \"{{query}}\" uses a personal field other than by counting it: {{reason}}",
                        Map.of("field", e.field(), "reason", e.getMessage()))));
            } catch (IllegalArgumentException e) {
                out.add(new Checked(index, name, datasetId, null, error("chart.invalid", index, name,
                        "The chart query \"{{query}}\" would be refused: {{reason}}", Map.of("reason", e.getMessage()))));
            }
        }
        return out;
    }

    private static void hints(Checked c, List<Finding> out) {
        ChartPlan p = c.plan();
        if (p.x() != null && p.x().time() && p.sqlZone() == null) {
            out.add(hint("chart.timeZone", c, "The chart query \"{{query}}\" has a time axis without timeZone: the database"
                    + " builds its buckets in its own zone. Set timeZone (e.g. America/New_York) for local days and hours.", Map.of()));
        }
        if (p.dialect().approximateQuantiles() && p.metrics().stream().anyMatch(m -> quantile(m.expression()))) {
            out.add(hint("chart.approximate", c, "The chart query \"{{query}}\" shows a median or percentile, which "
                    + "{{dialect}} computes as an approximation.", Map.of("dialect", p.dialect().name())));
        }
        for (DatasetSemantics.Field f : read(p)) {
            if ("suggested".equals(f.personalSource())) {
                out.add(hint("chart.undecided", c, "Field \"{{field}}\" of the chart query \"{{query}}\" looks like personal"
                        + " data ({{suggestion}}) and has no privacy decision: the chart only counts it and the drill masks"
                        + " it. Decide it in the data management.", Map.of("field", f.name(), "suggestion", f.suggestion())));
            }
        }
    }

    /** Every field a plan reads, in a stable order. */
    static Set<DatasetSemantics.Field> read(ChartPlan p) {
        Set<String> names = new LinkedHashSet<>();
        if (p.x() != null) names.add(p.x().field().name());
        p.groupBy().forEach(g -> names.add(g.name()));
        p.metrics().forEach(m -> MetricExpression.fields(m.expression(), names::add));
        p.filters().forEach(f -> f.fields(names::add));
        if (p.range() != null) names.add(p.range().field().name());
        p.drill().columns().forEach(f -> names.add(f.name()));
        Set<DatasetSemantics.Field> out = new LinkedHashSet<>();
        names.forEach(n -> {
            DatasetSemantics.Field f = p.dataset().field(n);
            if (f != null) out.add(f);
        });
        return out;
    }

    private static boolean quantile(MetricExpression.Node n) {
        return switch (n) {
            case MetricExpression.Agg a -> a.aggregation().quantile != null;
            case MetricExpression.Bin b -> quantile(b.left()) || quantile(b.right());
            case MetricExpression.Neg g -> quantile(g.inner());
            default -> false;
        };
    }

    private static Finding error(String rule, int index, String name, String message, Map<String, Object> values) {
        return finding(rule, Finding.ERROR, index, name, message, values);
    }

    private static Finding hint(String rule, Checked c, String message, Map<String, Object> values) {
        return finding(rule, Finding.HINT, c.index(), c.name(), message, values);
    }

    private static Finding finding(String rule, String severity, int index, String name, String message,
                                   Map<String, Object> extra) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("query", name);
        values.putAll(extra);
        String text = message;
        for (var e : values.entrySet()) {
            text = text.replace("{{" + e.getKey() + "}}", String.valueOf(e.getValue()));
        }
        String key = "queries[" + index + "].chart|" + rule + (extra.containsKey("field") ? "|" + extra.get("field") : "");
        return new Finding(rule, severity, key, null, null, name, null, "queries[" + index + "].chart", text,
                "pageCheck." + rule, values);
    }
}

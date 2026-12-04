package ai.octryx.capisco.appbuilder.chart;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.appbuilder.chart.post.ChartPostProcessor;
import ai.octryx.capisco.appbuilder.chart.post.ChartResult;
import ai.octryx.capisco.appbuilder.chart.spec.ChartSpec;
import ai.octryx.capisco.appbuilder.chart.sql.ChartCompiler;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlan;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlanner;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.query.RegisteredQueryService;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemanticsService;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.privacy.PageDeclarations;
import ai.octryx.capisco.privacy.PersonalDataMasking;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Runs chart queries: registered ones from the published layout for viewers, ad hoc previews for page editors. Every
 * statement takes the normal page query path (DatasetQueryService) and is masked by PersonalDataMasking.
 */
@Service
public class ChartQueryService {

    /** The query kind in a layout. */
    public static final String KIND = "chart";

    private final RegisteredQueryService registered;
    private final AppBuilderPageAccessService access;
    private final DatasetSemanticsService semantics;
    private final DatasetQueryService queries;
    private PersonalDataMasking masking;
    private Clock clock = Clock.systemUTC();

    public ChartQueryService(RegisteredQueryService registered, AppBuilderPageAccessService access,
                             DatasetSemanticsService semantics, DatasetQueryService queries) {
        this.registered = registered;
        this.access = access;
        this.semantics = semantics;
        this.queries = queries;
    }

    /** Optional so that plain unit tests can build the service; in the application it is always there. */
    @Autowired(required = false)
    void setMasking(PersonalDataMasking masking) {
        this.masking = masking;
    }

    void setClock(Clock clock) {
        this.clock = clock;
    }

    public record RunRequest(String query, Map<String, Object> values) {
    }

    public record DrillRequest(String query, Map<String, Object> values, ChartCompiler.Point point, Integer limit) {
    }

    public record PreviewRequest(Long datasetId, JsonNode chart, Map<String, Object> values, Long pageId,
                                 ChartCompiler.Point point, Integer limit) {
    }

    public ChartResult run(Long pageId, RunRequest r) {
        access.require(pageId, Permission.VIEW);
        Registered q = registered(pageId, r.query());
        ChartPlan plan = plan(q.datasetId(), q.chart(), r.values());
        // a published page's own read: its VIEW permission covers a dataset without an access list
        return ai.octryx.capisco.datamanagement.dataset.service.DatasetAccessGuard.forPublishedPage(
                () -> execute(plan, pageId, r.query(), declarations(pageId, false)));
    }

    public QueryResultDTO drill(Long pageId, DrillRequest r) {
        access.require(pageId, Permission.VIEW);
        Registered q = registered(pageId, r.query());
        ChartPlan plan = withDrillLimit(plan(q.datasetId(), q.chart(), r.values()), r.limit());
        QueryResultDTO rows = ai.octryx.capisco.datamanagement.dataset.service.DatasetAccessGuard.forPublishedPage(
                () -> drill(plan, point(r.point()), pageId, r.query(), declarations(pageId, false)));
        // The built statement is for ADMINs ("View SQL"); a viewer gets the rows, not the SQL.
        if (!access.isAdmin()) rows.setQuery(null);
        return rows;
    }

    /** The chart query of the published layout by name; anything else is not registered here. */
    Registered registered(Long pageId, String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Name the chart query.");
        }
        JsonNode layout = registered.published(pageId);
        for (JsonNode q : layout.path("queries")) {
            if (name.equals(q.path("name").asText()) && KIND.equals(q.path("kind").asText())) {
                String id = q.path("datasetId").asText("").trim();
                if (!id.matches("\\d{1,18}")) {
                    throw new IllegalArgumentException("The chart query '" + name + "' names no dataset.");
                }
                return new Registered(Long.valueOf(id), q.path("chart"));
            }
        }
        throw new EntityNotFoundException("This chart query is not registered in the published page.");
    }

    record Registered(Long datasetId, JsonNode chart) {
    }

    public ChartResult preview(PreviewRequest r) {
        requireBuilder(r.pageId());
        ChartPlan plan = plan(r.datasetId(), r.chart(), r.values());
        return execute(plan, r.pageId(), "chart preview", declarations(r.pageId(), true));
    }

    public QueryResultDTO previewDrill(PreviewRequest r) {
        requireBuilder(r.pageId());
        ChartPlan plan = withDrillLimit(plan(r.datasetId(), r.chart(), r.values()), r.limit());
        return drill(plan, point(r.point()), r.pageId(), "chart preview", declarations(r.pageId(), true));
    }

    /**
     * "View SQL": the statements as the compiler builds them, before the execution path adds the tenant, RLS and
     * user conditions. A top N shows its chart statement with an empty ranking - the real one exists only at run time.
     */
    public Map<String, Object> explain(PreviewRequest r) {
        if (!access.isAdmin()) {
            throw new AccessDeniedException("The generated SQL is shown to administrators.");
        }
        return ChartExplain.of(plan(r.datasetId(), r.chart(), r.values()), r.point());
    }

    /** The builder's field list: who may build may see which fields exist (personal ones flagged, never their values). */
    public Map<String, Object> fields(Long datasetId, Long pageId) {
        requireBuilder(pageId);
        return ChartFields.view(semantics.semantics(datasetId));
    }

    /**
     * Sample value of an unsaved metric for the ADMIN metric form, over {@code range} on the default time field
     * ("last 7 days" by default). Runs through the path of every chart (ACL, tenant filter, masking).
     */
    public Map<String, Object> sampleMetric(DatasetSemantics ds, String metric, String range, String timeZone) {
        if (!access.isAdmin()) {
            throw new AccessDeniedException("Dataset metrics are maintained by administrators.");
        }
        String id = "sample_value";
        for (int i = 1; ds.field(id) != null || ds.metrics().containsKey(id); i++) {
            id = "sample_value_" + i;
        }
        com.fasterxml.jackson.databind.node.ObjectNode chart = com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.objectNode();
        chart.put("version", 1);
        chart.putArray("metrics").addObject().put("id", id).put("metric", metric);
        chart.put("rowLimit", 1);
        String window = null;
        if (ds.defaultTimeColumn() != null) {
            window = range == null || range.isBlank() ? "last 7 days" : range.strip();
            chart.putObject("time").put("column", ds.defaultTimeColumn()).put("range", window);
        }
        if (timeZone != null && !timeZone.isBlank()) {
            chart.put("timeZone", timeZone.strip());
        }
        ChartPlan plan = ChartPlanner.plan(ChartSpec.read(chart), ds, Map.of(), clock.instant());
        ChartResult r = execute(plan, null, "metric sample", PageDeclarations.none());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("value", r.rows().isEmpty() ? null : r.rows().get(0).get(id));
        out.put("timeColumn", window == null ? null : ds.defaultTimeColumn());
        out.put("range", window);
        out.put("from", r.range() == null ? null : r.range().from());
        out.put("to", r.range() == null ? null : r.range().to());
        out.put("executionTimeMs", r.executionTimeMs());
        return out;
    }

    private void requireBuilder(Long pageId) {
        if (access.isAdmin()) {
            return;
        }
        if (pageId == null || !access.can(pageId, Permission.EDIT)) {
            throw new AccessDeniedException("Building charts is for administrators and the page's editors.");
        }
    }

    ChartPlan plan(Long datasetId, JsonNode chart, Map<String, Object> values) {
        if (datasetId == null) {
            throw new IllegalArgumentException("Name the dataset.");
        }
        ChartSpec spec = ChartSpec.read(chart);
        DatasetSemantics ds = semantics.semantics(datasetId);
        return ChartPlanner.plan(spec, ds, resolved(values), clock.instant());
    }

    /** Page values checked and with shown masks resolved to their real values. */
    Map<String, Object> resolved(Map<String, Object> values) {
        return ChartQueryParameterResolver.resolve(values, masking);
    }

    ChartResult execute(ChartPlan plan, Long pageId, String queryName, PageDeclarations page) {
        long started = System.currentTimeMillis();
        List<ChartCompiler.Series> top = null;
        if (plan.seriesLimit() != null) {
            String seriesSql = ChartCompiler.seriesSql(plan);
            top = ChartCompiler.series(plan, run(plan, seriesSql, plan.seriesLimit().count(), pageId, queryName).getRows());
        }
        String sql = ChartCompiler.chartSql(plan, top);
        QueryResultDTO answer = masked(plan, sql, run(plan, sql, plan.rowLimit() + 1, pageId, queryName), page);
        return ChartPostProcessor.apply(plan, answer.getRows() == null ? List.of() : answer.getRows(),
                System.currentTimeMillis() - started);
    }

    QueryResultDTO drill(ChartPlan plan, ChartCompiler.Point point, Long pageId, String queryName, PageDeclarations page) {
        List<ChartCompiler.Series> top = null;
        if (plan.seriesLimit() != null) {
            top = ChartCompiler.series(plan, run(plan, ChartCompiler.seriesSql(plan), plan.seriesLimit().count(), pageId,
                    queryName).getRows());
        }
        String sql = ChartCompiler.drillSql(plan, point, top);
        QueryResultDTO rows = masked(plan, sql, run(plan, sql, plan.drill().limit(), pageId, queryName + " · drill"), page);
        rows.setColumnLabels(drillLabels(plan.dataset(), rows.getColumns()));
        return rows;
    }

    /** Dataset field labels for the drill columns that have their own label; null when none has one. */
    static Map<String, String> drillLabels(DatasetSemantics dataset, List<String> columns) {
        if (columns == null) return null;
        Map<String, String> out = new LinkedHashMap<>();
        for (String c : columns) {
            DatasetSemantics.Field f = c == null ? null : dataset.field(c);
            if (f != null && f.label() != null && !f.label().isBlank() && !f.label().equals(c)) out.put(c, f.label());
        }
        return out.isEmpty() ? null : out;
    }

    private QueryResultDTO run(ChartPlan plan, String sql, int limit, Long pageId, String queryName) {
        QueryRequestDTO q = new QueryRequestDTO();
        q.setQuery(sql);
        q.setLimit(limit);
        q.setOffset(0);
        q.setPageId(pageId);
        q.setQueryName(queryName.length() > 80 ? queryName.substring(0, 80) : queryName);
        return queries.executeQuery(plan.dataset().datasetId(), q);
    }

    /**
     * Masks columns carrying a masked source column (by lineage) or declared personal by the page. Columns are also
     * looked up under their answer name, since the statement names them __x, __g1 ...
     */
    private QueryResultDTO masked(ChartPlan plan, String sql, QueryResultDTO answer, PageDeclarations page) {
        if (masking == null || !masking.active()) {
            return answer;
        }
        PersonalDataMasking.ColumnMasks lineage = masking.forSql(sql, plan.dataset().dataSourceIds(), page);
        Map<String, String> names = ChartCompiler.names(plan);
        PersonalDataMasking.ColumnMasks chart = column -> {
            var type = lineage.typeOf(column);
            String answerName = names.get(column);
            if (type == null && answerName != null) {
                type = lineage.typeOf(answerName);
            }
            // A field treated as personal without a mask decision is masked fully.
            DatasetSemantics.Field f = plan.dataset().field(column);
            return type == null && f != null && f.personal() ? ai.octryx.capisco.privacy.MaskType.FULL : type;
        };
        return masking.mask(answer, chart);
    }

    private PageDeclarations declarations(Long pageId, boolean working) {
        if (masking == null || pageId == null) {
            return PageDeclarations.none();
        }
        return working ? masking.workingDeclarations(pageId) : masking.publishedDeclarations(pageId);
    }

    private static ChartCompiler.Point point(ChartCompiler.Point p) {
        if (p == null) {
            throw new IllegalArgumentException("Name the point to drill into.");
        }
        return p;
    }

    private static ChartPlan withDrillLimit(ChartPlan p, Integer limit) {
        if (limit == null) {
            return p;
        }
        if (limit < 1 || limit > 500) {
            throw new IllegalArgumentException("The drill limit is 1 to 500.");
        }
        return new ChartPlan(p.dataset(), p.dialect(), p.zone(), p.sqlZone(), p.metrics(), p.x(), p.groupBy(),
                p.seriesLimit(), p.filters(), p.range(), p.sort(), p.rowLimit(), p.shifts(), p.comparison(), p.rolling(),
                p.contribution(), p.fill(), p.band(), new ChartPlan.Drill(p.drill().columns(), limit), p.crossFilter());
    }
}

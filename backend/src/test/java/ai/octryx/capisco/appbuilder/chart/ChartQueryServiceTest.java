package ai.octryx.capisco.appbuilder.chart;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.appbuilder.chart.post.ChartResult;
import ai.octryx.capisco.appbuilder.chart.sql.ChartCompiler;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.query.RegisteredQueryService;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemanticsService;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.privacy.MaskType;
import ai.octryx.capisco.privacy.MaskingFixture;
import jakarta.persistence.EntityNotFoundException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

import java.time.Clock;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The chart service end to end with the database replaced: the description comes from the published page and nowhere
 * else, every statement goes through DatasetQueryService.executeQuery, the answer is masked by the lineage of the built
 * statement, and preview / explain stay with the builders.
 */
class ChartQueryServiceTest {

    private static final String LAYOUT = "{'containers':[],'queries':["
            + "{'name':'plain','kind':'sql','datasetId':45,'sql':'SELECT 1'},"
            + "{'name':'chartCancellations','kind':'chart','datasetId':45,'chart':{'metrics':[{'metric':'cancellations'},"
            + "{'id':'customers','column':'customer_hash','aggregate':'count_distinct'}],'x':{'column':'order_ts','grain':'day'},"
            + "'groupBy':['region'],'seriesLimit':{'count':1,'otherLabel':'Other'},"
            + "'filters':[{'column':'status','op':'in','param':'statuses'}],'time':{'range':'last 7 days'},"
            + "'drill':{'columns':['order_ts','store','customer_hash','email','customer_mobile_phone'],'limit':20}}}]}";

    private final List<String> executed = new ArrayList<>();
    private final MaskingFixture masking = new MaskingFixture()
            .decide("demo.orders", "customer_hash", MaskType.FULL)
            .decide("demo.orders", "email", MaskType.EMAIL);
    private boolean admin;
    private boolean editor;

    private final DatasetQueryService queries = new DatasetQueryService(null, null, null, null, null, null, null, null, null, null) {
        @Override
        public QueryResultDTO executeQuery(Long datasetId, QueryRequestDTO q) {
            assertEquals(45L, datasetId);
            executed.add(q.getQuery());
            List<Map<String, Object>> rows = new ArrayList<>();
            if (q.getQuery().contains("\"__rank\"")) {
                rows.add(row("__g1", "Group", "__rank", 12));
            } else if (q.getQuery().startsWith("SELECT \"order_ts\", \"store\"")) {
                rows.add(row("order_ts", "2026-11-03T10:00:00", "store", "Shop A", "customer_hash", "4f2a9c", "email", "john@example.com",
                        "customer_mobile_phone", "+15555550100"));
            } else {
                rows.add(row("__x", "2026-11-03T00:00:00", "__g1", "Group", "__m1", 7, "__m2", 3));
                rows.add(row("__x", "2026-11-03T00:00:00", "__g1", "Other", "__m1", 2, "__m2", 2));
            }
            return new QueryResultDTO(new ArrayList<>(rows.get(0).keySet()), rows, rows.size(), 1, q.getQuery(), false);
        }
    };

    private static Map<String, Object> row(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    private ChartQueryService service() {
        JsonNode layout = ChartFixture.tree(LAYOUT);
        RegisteredQueryService registered = new RegisteredQueryService(null, null, null, null, null, null, null) {
            @Override
            public JsonNode published(Long pageId) {
                assertEquals(5L, pageId);
                return layout;
            }
        };
        AppBuilderPageAccessService access = new AppBuilderPageAccessService(null, null, null, null) {
            @Override public void require(Long id, Permission p) { }
            @Override public boolean can(Long id, Permission p) { return p == Permission.VIEW || editor; }
            @Override public boolean isAdmin() { return admin; }
            @Override public String currentUsername() { return "analyst"; }
        };
        DatasetSemanticsService semantics = new DatasetSemanticsService(null) {
            @Override
            public DatasetSemantics semantics(Long id) {
                return ChartFixture.semantics(ChartFixture.CLICKHOUSE);
            }
        };
        ChartQueryService s = new ChartQueryService(registered, access, semantics, queries);
        s.setMasking(masking.service);
        s.setClock(Clock.fixed(ChartFixture.NOW, ZoneOffset.UTC));
        return s;
    }

    @Test
    @DisplayName("A registered chart runs the published description: ranking first, then the chart; a count stays a count")
    void registeredRun() {
        ChartResult r = service().run(5L, new ChartQueryService.RunRequest("chartCancellations", Map.of("statuses", List.of("cancelled", "pending"))));
        assertEquals(2, executed.size(), "series statement, then chart statement");
        assertTrue(executed.get(1).contains("CASE WHEN (\"region\" = 'Group') THEN toString(\"region\") ELSE 'Other' END"),
                executed.get(1));
        assertTrue(executed.get(1).contains("\"status\" IN ('cancelled', 'pending')"), executed.get(1));
        Map<String, Object> first = r.rows().get(0);
        assertEquals("2026-11-03T00:00:00", first.get("order_ts"));
        assertEquals("Group", first.get("region"));
        assertEquals(7, first.get("cancellations"));
        assertEquals(3, first.get("customers"), "count_distinct of a personal field is a count - not masked");
        assertEquals(List.of("x", "group", "metric", "metric"), r.columns().stream().map(ChartResult.Column::role).toList());
    }

    @Test
    @DisplayName("A column the page declares personal is masked under its answer name, though the statement names it __g1")
    void pageDeclarationApplies() {
        masking.layout = "{\"privacy\":{\"fields\":[{\"column\":\"region\",\"mask\":\"FULL\"}]}}";
        ChartResult r = service().run(5L, new ChartQueryService.RunRequest("chartCancellations", Map.of()));
        assertNotEquals("Group", r.rows().get(0).get("region"));
        assertEquals(7, r.rows().get(0).get("cancellations"));
    }

    @Test
    @DisplayName("Only a chart query of the published page runs - not an SQL query of the same page, not an unknown name")
    void onlyRegistered() {
        ChartQueryService s = service();
        assertThrows(EntityNotFoundException.class, () -> s.run(5L, new ChartQueryService.RunRequest("plain", Map.of())));
        assertThrows(EntityNotFoundException.class, () -> s.run(5L, new ChartQueryService.RunRequest("chartX", Map.of())));
        assertTrue(executed.isEmpty());
    }

    @Test
    @DisplayName("Drill: the rows behind a point - personal columns leave the server masked")
    void drillMasked() {
        QueryResultDTO r = service().drill(5L, new ChartQueryService.DrillRequest("chartCancellations", Map.of(),
                new ChartCompiler.Point("2026-11-03T00:00:00", Map.of("region", "Group")), 10));
        String sql = executed.get(executed.size() - 1);
        assertTrue(sql.contains("\"region\" = 'Group'") && sql.endsWith("LIMIT 10"), sql);
        Map<String, Object> row = r.getRows().get(0);
        assertEquals("Shop A", row.get("store"));
        assertNotEquals("4f2a9c", row.get("customer_hash"));
        assertTrue(String.valueOf(row.get("email")).startsWith("j***@example.com"), String.valueOf(row.get("email")));
        assertNotEquals("+15555550100", row.get("customer_mobile_phone"), "undecided but personal-looking: masked too");
        // the table headers: the dataset's field labels, only where a field has one of its own
        assertEquals("Store", r.getColumnLabels().get("store"));
        assertEquals("Ordered", r.getColumnLabels().get("order_ts"));
        assertEquals("Mobile", r.getColumnLabels().get("customer_mobile_phone"), "a masked column keeps its header");
    }

    @Test
    @DisplayName("Drill labels: only dataset fields with a label of their own; none at all -> left out of the answer")
    void drillLabelsOnlyReal() {
        var ds = ChartFixture.semantics(ChartFixture.CLICKHOUSE);
        assertEquals(Map.of("store", "Store"), ChartQueryService.drillLabels(ds, List.of("store", "no_such_column")));
        assertNull(ChartQueryService.drillLabels(ds, List.of("no_such_column")));
        assertNull(ChartQueryService.drillLabels(ds, null));
        assertNull(new QueryResultDTO().getColumnLabels(), "other answers carry no labels (omitted in the JSON)");
    }

    @Test
    @DisplayName("Drill: a viewer gets the rows, not the built SQL; an admin keeps it")
    void drillHidesSqlFromViewers() {
        var request = new ChartQueryService.DrillRequest("chartCancellations", Map.of(),
                new ChartCompiler.Point("2026-11-03T00:00:00", Map.of("region", "Group")), 10);
        assertNull(service().drill(5L, request).getQuery());
        admin = true;
        assertNotNull(service().drill(5L, request).getQuery());
    }

    @Test
    @DisplayName("Preview needs an admin or an editor of the page; explain needs an admin")
    void builderOnly() {
        ChartQueryService s = service();
        var request = new ChartQueryService.PreviewRequest(45L, ChartFixture.tree("{'metrics':[{'aggregate':'count'}]}"),
                Map.of(), 5L, null, null);
        assertThrows(AccessDeniedException.class, () -> s.preview(request));
        assertThrows(AccessDeniedException.class, () -> s.fields(45L, 5L));
        assertThrows(AccessDeniedException.class, () -> s.explain(request));
        editor = true;
        assertEquals(2, s.preview(request).rowCount());
        assertThrows(AccessDeniedException.class, () -> s.explain(request));
        admin = true;
        Map<String, Object> explained = s.explain(request);
        assertEquals("clickhouse", explained.get("dialect"));
        assertTrue(String.valueOf(explained.get("sql")).startsWith("SELECT COUNT(*) AS \"__m1\""));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> fields = (List<Map<String, Object>>) s.fields(45L, null).get("fields");
        Map<String, Object> customer = fields.stream().filter(f -> f.get("name").equals("customer_hash")).findFirst().orElseThrow();
        assertEquals(true, customer.get("personal"));
        @SuppressWarnings("unchecked")
        Map<String, Object> usage = (Map<String, Object>) customer.get("usage");
        assertEquals(false, usage.get("dimension"));
        assertEquals(List.of("count", "count_distinct"), usage.get("aggregates"));
    }
}

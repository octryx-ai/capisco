package ai.octryx.capisco.datamanagement.dataset.semantics;

import ai.octryx.capisco.appbuilder.chart.ChartFixture;
import ai.octryx.capisco.appbuilder.chart.ChartQueryService;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The dry check of a metric before it is saved ("Create metric" in the chart builder, ADMIN): the same
 * rules as the save, nothing written, and what an edit would break is said before it happens.
 */
class MetricCheckTest {

    private static DatasetSemanticsService.MetricCheck check(Dataset d, String name, String expression, String format) {
        return DatasetSemanticsService.checkMetric(d, ChartFixture.decisions(),
                new DatasetSemanticsService.MetricUpdate(name, null, expression, format, null));
    }

    private static DatasetSemanticsService.MetricCheck check(String name, String expression) {
        return check(ChartFixture.dataset(ChartFixture.CLICKHOUSE), name, expression, null);
    }

    @Test
    @DisplayName("A new metric checks like a saved one - and the dataset stays as it was")
    void newMetric() {
        Dataset d = ChartFixture.dataset(ChartFixture.CLICKHOUSE);
        DatasetSemanticsService.MetricCheck c = check(d, "pending_orders", "count(*, status = 'pending')", "integer");
        assertTrue(c.valid(), c.problems().toString());
        assertEquals(List.of("status"), c.fields());
        assertEquals(List.of(), c.metrics());
        assertTrue(c.candidate().metrics().get("pending_orders").usable());
        assertEquals(3, d.getMetrics().size(), "nothing added to the dataset");
    }

    @Test
    @DisplayName("Metrics named in the expression are listed, and their fields are read through them")
    void namesOtherMetrics() {
        DatasetSemanticsService.MetricCheck c = check("cancel_pct", "cancellations / orders * 100");
        assertTrue(c.valid(), c.problems().toString());
        assertEquals(List.of("cancellations", "orders"), c.metrics());
        assertEquals(List.of("status"), c.fields());
    }

    @Test
    @DisplayName("Syntax, unknown names and personal fields are refused with the reason of the save")
    void refused() {
        assertTrue(check("x1", "count(*, status = ").problems().get("expression").contains("refused"));
        assertTrue(check("x1", "sum(amount) +").problems().get("expression").contains("refused"));
        assertTrue(check("x1", "sum(nope)").problems().get("expression").contains("nope"));
        assertTrue(check("x1", "amount").problems().get("expression").contains("inside an aggregate"));
        assertTrue(check("x1", "sum(status)").problems().get("expression").contains("number"));
        DatasetSemanticsService.MetricCheck personal = check("x1", "max(customer_hash)");
        assertFalse(personal.valid());
        assertTrue(personal.problems().get("expression").contains("personal"));
        DatasetSemanticsService.MetricCheck counted = check("customers", "count_distinct(customer_hash)");
        assertTrue(counted.valid(), counted.problems().toString());
        assertEquals(List.of("customer_hash"), counted.personal(), "a personal field may be counted - and is listed as personal");
        assertFalse(check("x1", "").valid());
    }

    @Test
    @DisplayName("Name and format: plain name, not a field's, not the compiler's __; a short format hint")
    void nameAndFormat() {
        Dataset d = ChartFixture.dataset(ChartFixture.CLICKHOUSE);
        assertTrue(check(d, "status", "count(*)", null).problems().containsKey("name"));
        assertTrue(check(d, "Status", "count(*)", null).problems().containsKey("name"), "a field name in any case");
        assertTrue(check(d, "cancel rate", "count(*)", null).problems().containsKey("name"));
        assertTrue(check(d, "__x", "count(*)", null).problems().containsKey("name"));
        assertTrue(check(d, "", "count(*)", null).problems().containsKey("name"));
        DatasetSemanticsService.MetricCheck badFormat = check(d, "rows", "count(*)", "percent; drop");
        assertEquals(List.of("format"), List.copyOf(badFormat.problems().keySet()), "the expression itself is fine");
        assertTrue(check(d, "rows", "count(*)", "currency:EUR").valid());
        DatasetSemanticsService.MetricCheck noName = check(d, "", "count(*, status = 'cancelled')", null);
        assertFalse(noName.problems().containsKey("expression"), "the expression is checked while the name is missing");
    }

    @Test
    @DisplayName("Editing a metric others use: what would stop working is listed; a self reference is refused")
    void breaksAndCycles() {
        DatasetSemanticsService.MetricCheck c = check("cancellations", "sum(status)");
        assertFalse(c.valid());
        assertEquals(1, c.breaks().size());
        assertEquals("cancel_rate", c.breaks().get(0).get("name"));
        DatasetSemanticsService.MetricCheck fine = check("cancellations", "count(*, status in ('cancelled', 'pending'))");
        assertTrue(fine.valid(), fine.problems().toString());
        assertEquals(List.of(), fine.breaks());
        assertTrue(check("cancellations", "cancellations + 1").problems().get("expression").contains("itself"));
        assertTrue(check("orders", "cancel_rate * 2").problems().get("expression").contains("itself"),
                "orders -> cancel_rate -> orders");
    }

    // ------------------------------------------------------------------ endpoint, with a sample value

    private final List<String> executed = new ArrayList<>();
    private boolean admin = true;

    private DatasetSemanticsController controller(boolean withCharts) {
        DatasetSemanticsService service = new DatasetSemanticsService(null) {
            @Override
            public MetricCheck checkMetric(Long id, MetricUpdate m) {
                if (id != 45L) throw new jakarta.persistence.EntityNotFoundException("Dataset " + id + " not found");
                return checkMetric(ChartFixture.dataset(ChartFixture.CLICKHOUSE), ChartFixture.decisions(), m);
            }
        };
        DatasetQueryService queries = new DatasetQueryService(null, null, null, null, null, null, null, null, null, null) {
            @Override
            public QueryResultDTO executeQuery(Long datasetId, QueryRequestDTO q) {
                executed.add(q.getQuery());
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("__m1", 42);
                return new QueryResultDTO(List.of("__m1"), List.of(row), 1, 1, q.getQuery(), false);
            }
        };
        AppBuilderPageAccessService access = new AppBuilderPageAccessService(null, null, null, null) {
            @Override public void require(Long id, Permission p) { }
            @Override public boolean can(Long id, Permission p) { return false; }
            @Override public boolean isAdmin() { return admin; }
            @Override public String currentUsername() { return "admin"; }
        };
        DatasetSemanticsController c = new DatasetSemanticsController(service);
        if (withCharts) {
            c.setCharts(new ChartQueryService(null, access, service, queries));
        }
        return c;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> body(ResponseEntity<?> r) {
        assertEquals(200, r.getStatusCode().value());
        return (Map<String, Object>) r.getBody();
    }

    @Test
    @DisplayName("POST …/metrics/validate: problems per part, no statement without 'sample', one value with it")
    void endpoint() {
        DatasetSemanticsController c = controller(true);
        Map<String, Object> bad = body(c.validateMetric(45L, new DatasetSemanticsController.MetricCheckRequest(
                "pending_orders", null, "count(*, status = ", null, null, true, null, null)));
        assertEquals(false, bad.get("valid"));
        assertTrue(((Map<String, String>) bad.get("problems")).containsKey("expression"));
        assertNull(bad.get("sample"));
        assertTrue(executed.isEmpty(), "an invalid metric never runs");

        Map<String, Object> dry = body(c.validateMetric(45L, new DatasetSemanticsController.MetricCheckRequest(
                "pending_orders", "Pending orders", "count(*, status = 'pending')", "integer", null, false, null, null)));
        assertEquals(true, dry.get("valid"));
        assertTrue(executed.isEmpty(), "without sample nothing runs");

        Map<String, Object> sampled = body(c.validateMetric(45L, new DatasetSemanticsController.MetricCheckRequest(
                "pending_orders", "Pending orders", "count(*, status = 'pending')", "integer", null, true, "last 30 days", "Europe/Paris")));
        assertEquals(1, executed.size());
        String sql = executed.get(0);
        assertTrue(sql.contains("'pending'"), sql);
        assertTrue(sql.contains("\"order_ts\""), "the default time field bounds the sample: " + sql);
        Map<String, Object> sample = (Map<String, Object>) sampled.get("sample");
        assertEquals(42, sample.get("value"));
        assertEquals("last 30 days", sample.get("range"));
        assertEquals("order_ts", sample.get("timeColumn"));
        assertNull(sampled.get("sampleError"));
    }

    @Test
    @DisplayName("A sample that cannot run is reported, not thrown; unknown dataset is 404; samples are for administrators")
    void sampleFailures() {
        Map<String, Object> noCharts = body(controller(false).validateMetric(45L, new DatasetSemanticsController.MetricCheckRequest(
                "pending_orders", null, "count(*)", null, null, true, null, null)));
        assertEquals(true, noCharts.get("valid"));
        assertNotNull(noCharts.get("sampleError"));

        Map<String, Object> badRange = body(controller(true).validateMetric(45L, new DatasetSemanticsController.MetricCheckRequest(
                "pending_orders", null, "count(*)", null, null, true, "since forever", null)));
        assertEquals(true, badRange.get("valid"));
        assertNotNull(badRange.get("sampleError"));

        assertEquals(404, controller(true).validateMetric(99L, new DatasetSemanticsController.MetricCheckRequest(
                "pending_orders", null, "count(*)", null, null, false, null, null)).getStatusCode().value());

        admin = false;
        Map<String, Object> denied = body(controller(true).validateMetric(45L, new DatasetSemanticsController.MetricCheckRequest(
                "pending_orders", null, "count(*)", null, null, true, null, null)));
        assertNotNull(denied.get("sampleError"));
        assertTrue(executed.isEmpty(), "no statement for a non-administrator");
    }

    @Test
    @DisplayName("The privacy review names the tables the dataset reads (where its decisions are taken)")
    void privacyTables() {
        Map<String, Object> r = DatasetSemanticsController.privacy(ChartFixture.semantics(ChartFixture.CLICKHOUSE));
        assertEquals(List.of("demo.orders"), r.get("tables"));
    }

    @Test
    @DisplayName("Without administrator rights the chart service gives no sample")
    void sampleNeedsAdmin() {
        ChartQueryService charts = new ChartQueryService(null, new AppBuilderPageAccessService(null, null, null, null) {
            @Override public boolean isAdmin() { return false; }
        }, null, null);
        assertThrows(AccessDeniedException.class, () -> charts.sampleMetric(ChartFixture.semantics(ChartFixture.CLICKHOUSE),
                "cancellations", null, null));
    }
}

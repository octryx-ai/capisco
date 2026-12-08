package ai.octryx.capisco.telemetry;

import ai.octryx.capisco.appbuilder.chart.sql.ClickHouseDialect;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.moduleapi.telemetry.Telemetry;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryQuery;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryShape;
import ai.octryx.capisco.tenant.TenantFilterService;
import org.junit.jupiter.api.*;

import java.net.InetSocketAddress;
import java.net.Socket;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Runs the telemetry statements on a local ClickHouse (TELEMETRY_LIVE_CH, default localhost:55860, user and password
 * demo) through the page path's tenant filter, as a user of the tenant "uk"; skipped when nothing listens. The fixture
 * has OpenTelemetry column names and rows of "uk", "eu" and a foreign tenant.
 */
class TelemetryLiveClickHouseTest {

    private static final String HOSTPORT = System.getenv().getOrDefault("TELEMETRY_LIVE_CH", "localhost:55860");
    private static final Instant T0 = Instant.parse("2026-12-08T10:00:00Z");
    private static Connection c;
    private final TelemetryTenantScope scope = new TelemetryTenantScope();
    private final DataSource source = source();

    @BeforeAll
    static void connect() throws Exception {
        String[] hp = HOSTPORT.split(":");
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress(hp[0], Integer.parseInt(hp[1])), 500);
        } catch (Exception notThere) {
            Assumptions.abort("no ClickHouse on " + HOSTPORT);
        }
        Properties p = new Properties();
        p.setProperty("user", "demo");
        p.setProperty("password", "demo");
        c = DriverManager.getConnection("jdbc:clickhouse://" + HOSTPORT + "/default", p);
        try (Statement st = c.createStatement()) {
            st.execute("CREATE DATABASE IF NOT EXISTS capisco_telemetry_test");
            st.execute("DROP TABLE IF EXISTS capisco_telemetry_test.logs");
            st.execute("DROP TABLE IF EXISTS capisco_telemetry_test.spans");
            st.execute("DROP TABLE IF EXISTS capisco_telemetry_test.metrics");
            st.execute("CREATE TABLE capisco_telemetry_test.metrics (TimeUnix DateTime, MetricName LowCardinality(String),"
                    + " Value Float64, ServiceName LowCardinality(String), MetricUnit String, Attributes Map(LowCardinality(String), String),"
                    + " ResourceAttributes Map(LowCardinality(String), String),"
                    + " TenantId LowCardinality(String) MATERIALIZED ResourceAttributes['tenant.id']) ENGINE = MergeTree ORDER BY TimeUnix");
            st.execute("INSERT INTO capisco_telemetry_test.metrics (TimeUnix, MetricName, Value, ServiceName, MetricUnit, Attributes,"
                    + " ResourceAttributes) VALUES"
                    + " ('2026-12-08 10:00:00', 'http.server.requests', 10, 'web', '{request}', map('outcome','ok'), map('tenant.id','uk')),"
                    + " ('2026-12-08 10:00:30', 'http.server.requests', 2, 'web', '{request}', map('outcome','error'), map('tenant.id','uk')),"
                    + " ('2026-12-08 10:01:00', 'http.server.requests', 12, 'web', '{request}', map('outcome','ok'), map('tenant.id','uk')),"
                    + " ('2026-12-08 10:00:00', 'http.server.requests', 500, 'web', '{request}', map('outcome','ok'), map('tenant.id','eu'))");
            st.execute("CREATE TABLE capisco_telemetry_test.logs (Timestamp DateTime64(9), TraceId String, SpanId String,"
                    + " SeverityText LowCardinality(String), ServiceName LowCardinality(String), Body String,"
                    + " LogAttributes Map(LowCardinality(String), String), ResourceAttributes Map(LowCardinality(String), String),"
                    + " TenantId LowCardinality(String) MATERIALIZED ResourceAttributes['tenant.id']) ENGINE = MergeTree ORDER BY Timestamp");
            st.execute("CREATE TABLE capisco_telemetry_test.spans (Timestamp DateTime64(9), TraceId String, SpanId String,"
                    + " ParentSpanId String, SpanName LowCardinality(String), SpanKind LowCardinality(String),"
                    + " ServiceName LowCardinality(String), Duration UInt64, StatusCode LowCardinality(String), StatusMessage String,"
                    + " SpanAttributes Map(LowCardinality(String), String), ResourceAttributes Map(LowCardinality(String), String),"
                    + " TenantId LowCardinality(String) MATERIALIZED ResourceAttributes['tenant.id']) ENGINE = MergeTree ORDER BY Timestamp");
            st.execute("INSERT INTO capisco_telemetry_test.logs (Timestamp, TraceId, SpanId, SeverityText, ServiceName, Body,"
                    + " LogAttributes, ResourceAttributes) VALUES"
                    + " ('2026-12-08 10:00:01', 't1', 's1', 'INFO', 'web', 'GET /books 200', map('route','/books'), map('tenant.id','uk','host.name','web-1')),"
                    + " ('2026-12-08 10:00:02', 't1', 's2', 'ERROR', 'payment', 'Payment timed out', map('card','4111'), map('tenant.id','uk','host.name','pay-1')),"
                    + " ('2026-12-08 10:00:03', '', '', 'WARN', 'payment', 'Retry O''Brien \\\\ path', map(), map('tenant.id','uk','host.name','pay-1')),"
                    + " ('2026-12-08 10:00:04', 't9', 's9', 'ERROR', 'payment', 'Payment timed out', map(), map('tenant.id','eu')),"
                    + " ('2026-12-08 10:00:05', 'tx', 'sx', 'ERROR', 'payment', 'Payment timed out', map(), map('tenant.id','zz'))");
            st.execute("INSERT INTO capisco_telemetry_test.spans (Timestamp, TraceId, SpanId, ParentSpanId, SpanName, SpanKind,"
                    + " ServiceName, Duration, StatusCode, StatusMessage, SpanAttributes, ResourceAttributes) VALUES"
                    + " ('2026-12-08 10:00:00', 't1', 's1', '', 'POST /checkout', 'Server', 'web', 120000000, 'Error', 'bad gateway', map(), map('tenant.id','uk')),"
                    + " ('2026-12-08 10:00:00.010', 't1', 's2', 's1', 'Authorise', 'Server', 'payment', 100000000, 'Error', 'timeout', map('card','4111'), map('tenant.id','uk')),"
                    + " ('2026-12-08 10:00:00.020', 't1', 's3', 's1', 'Reserve', 'Server', 'inventory', 5000000, 'Ok', '', map(), map('tenant.id','uk')),"
                    + " ('2026-12-08 10:00:00', 't9', 's9', '', 'POST /checkout', 'Server', 'web', 90000000, 'Ok', '', map(), map('tenant.id','eu')),"
                    + " ('2026-12-08 10:00:00.005', 't9', 's10', 's9', 'Authorise', 'Server', 'payment', 80000000, 'Ok', '', map(), map('tenant.id','eu'))");
        }
    }

    @AfterAll
    static void close() throws Exception {
        if (c != null) c.close();
    }

    @AfterEach
    void out() {
        scope.logOut();
    }

    private static DataSource source() {
        DataSource ds = new DataSource();
        ds.setId(9L);
        ds.setName("telemetry");
        ds.setDriverClass("com.clickhouse.jdbc.ClickHouseDriver");
        ds.setTenantColumn("TenantId");
        return ds;
    }

    private DatasetTelemetryReader reader(String table, TelemetryShape shape, List<String> masked) {
        TelemetrySettings s = new TelemetrySettings(shape, TelemetrySettings.otel(shape).columns(), "ns", masked);
        return new DatasetTelemetryReader("capisco_telemetry_test." + table, s, new TelemetrySql(new ClickHouseDialect()),
                (sql, limit) -> run(scope.scoped(sql, source)));
    }

    private static List<Map<String, Object>> run(String sql) {
        List<Map<String, Object>> out = new ArrayList<>();
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            var md = rs.getMetaData();
            while (rs.next()) {
                Map<String, Object> row = new LinkedHashMap<>();
                for (int i = 1; i <= md.getColumnCount(); i++) row.put(md.getColumnLabel(i).toLowerCase(Locale.ROOT), rs.getObject(i));
                out.add(row);
            }
        } catch (Exception e) {
            throw new AssertionError("SQL failed: " + sql, e);
        }
        return out;
    }

    private static TelemetryQuery window(String text, Map<String, List<String>> include) {
        return new TelemetryQuery(T0, T0.plus(Duration.ofMinutes(5)), text, include, Map.of(), null, null, null, 100);
    }

    @Test
    void logsStayInTheCallersTenant() {
        scope.logIn("ops", Set.of("USER"), 10);
        var page = reader("logs", TelemetryShape.LOGS, List.of("card")).logs(window(null, Map.of()));
        assertEquals(List.of("Retry O'Brien \\ path", "Payment timed out", "GET /books 200"),
                page.rows().stream().map(Telemetry.LogLine::body).toList(), "newest first, only tenant uk");
        assertEquals("***", page.rows().get(1).attributes().get("card"), "masked attribute");
        assertEquals("pay-1", page.rows().get(1).resource().get("host.name"));
        assertTrue(page.rows().get(0).time().isAfter(page.rows().get(1).time()));
    }

    @Test
    void searchFiltersFacetsAndHistogram() {
        scope.logIn("ops", Set.of("USER"), 10);
        var r = reader("logs", TelemetryShape.LOGS, List.of("card"));
        assertEquals(1, r.logs(window("o'brien \\", Map.of())).rows().size(), "quotes and backslashes are data");
        assertEquals(1, r.logs(window("timed", Map.of("severity", List.of("ERROR")))).rows().size());
        assertEquals(2, r.logs(window(null, Map.of("host", List.of("pay-1")))).rows().size());
        var facets = r.logFacets(window(null, Map.of()), List.of("severity", "service", "attr.route"), 5);
        assertTrue(facets.contains(new Telemetry.FacetValue("service", "payment", 2)), facets.toString());
        assertThrows(IllegalArgumentException.class, () -> r.logFacets(window(null, Map.of()), List.of("attr.card"), 5),
                "no facets over a masked attribute");
        assertThrows(IllegalArgumentException.class, () -> r.logs(window(null, Map.of("attr.x'y", List.of("1")))));
        long total = r.logHistogram(window(null, Map.of()), Duration.ofMinutes(1)).stream().mapToLong(Telemetry.Bucket::count).sum();
        assertEquals(3, total);
        assertEquals(List.of("Payment timed out", "Retry O'Brien \\ path"), r.logContext("payment", T0.plusSeconds(2), 5, 5)
                .stream().map(Telemetry.LogLine::body).toList());
    }

    @Test
    void tracesTreeAndServiceEdges() {
        scope.logIn("ops", Set.of("USER"), 10);
        var r = reader("spans", TelemetryShape.SPANS, List.of("card"));
        var traces = r.traces(window(null, Map.of())).rows();
        assertEquals(1, traces.size(), "the eu trace is not visible");
        assertEquals(new Telemetry.TraceSummary("t1", T0, "web", "POST /checkout", 120.0, 3, 2), traces.get(0));
        var spans = r.trace("t1", T0.minusSeconds(60), T0.plusSeconds(60));
        assertEquals(List.of("s1", "s2", "s3"), spans.stream().map(Telemetry.Span::spanId).toList());
        assertEquals("***", spans.get(1).attributes().get("card"));
        assertTrue(r.trace("t9", T0.minusSeconds(60), T0.plusSeconds(60)).isEmpty(), "another tenant's trace");
        var edges = r.serviceEdges(window(null, Map.of()));
        assertEquals(Set.of("web>payment:1:1", "web>inventory:1:0"), new HashSet<>(edges.stream()
                .map(e -> e.source() + ">" + e.target() + ":" + e.calls() + ":" + e.errors()).toList()));
        var stats = r.spanStats(window(null, Map.of()), Duration.ofMinutes(5));
        assertEquals(Set.of("web:1:1", "payment:1:1", "inventory:1:0"), new HashSet<>(stats.stream()
                .map(x -> x.service() + ":" + x.calls() + ":" + x.errors()).toList()), "only the uk spans, per service");
    }

    @Test
    void metricsPerBucketAndSeries() {
        scope.logIn("ops", Set.of("USER"), 10);
        var r = reader("metrics", TelemetryShape.METRICS, List.of());
        assertEquals(List.of("http.server.requests"), r.metricNames(window(null, Map.of())));
        var sum = r.metric(window(null, Map.of()), "http.server.requests", "sum", Duration.ofMinutes(1), List.of());
        assertEquals(List.of(12.0, 12.0), sum.stream().map(Telemetry.MetricPoint::value).toList(), "eu's 500 is not counted");
        var byOutcome = r.metric(window(null, Map.of()), "http.server.requests", "sum", Duration.ofMinutes(5), List.of("attr.outcome"));
        assertEquals(Map.of("ok", 22.0, "error", 2.0), Map.of(byOutcome.get(0).attributes().get("attr.outcome"), byOutcome.get(0).value(),
                byOutcome.get(1).attributes().get("attr.outcome"), byOutcome.get(1).value()));
        assertEquals("{request}", sum.get(0).unit());
    }

    @Test
    void anAdministratorSeesEveryTenant() {
        scope.logIn("admin", Set.of("ADMIN"), 1);
        assertEquals(5, reader("logs", TelemetryShape.LOGS, List.of()).logs(window(null, Map.of())).rows().size());
    }
}

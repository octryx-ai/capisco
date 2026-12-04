package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.appbuilder.chart.post.ChartPostProcessor;
import ai.octryx.capisco.appbuilder.chart.post.ChartResult;
import ai.octryx.capisco.appbuilder.chart.sql.ChartCompiler;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlan;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlanner;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemanticsService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

import java.net.InetSocketAddress;
import java.net.Socket;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Runs the compiled statements on local engines (PostgreSQL :5432 capisco_test, Trino :8085, ClickHouse :18123 with
 * CHART_LIVE_CH_PASSWORD), skipping unreachable ones. The dataset is seven inline rows including a foreign tenant,
 * and results are checked against hand-counted values.
 */
class ChartLiveDatabaseTest {

    private final TenantScope scope = new TenantScope();

    @AfterEach
    void out() {
        scope.logOut();
    }

    record Engine(String driver, String url, Properties props, String host, int port, String relation) {
    }

    private static final String[][] ROWS = {
            {"2026-11-04 08:00:00", "Group", "Shop A", "cancelled", "12.5", "700", "c1", "a@example.com", "true", "70"},
            {"2026-11-04 09:30:00", "Group", "Shop B", "approve", "99.9", "300", "c2", null, "false", "70"},
            {"2026-11-03 12:00:00", "Northwind", "Shop A", "cancelled", "5.0", "800", "c1", "b@example.com", "true", "71"},
            {"2026-10-28 08:05:00", "Group", "Shop A", "cancelled", "20.0", "650", "c3", null, "true", "70"},
            {"2026-10-21 07:10:00", "Group", "Shop C", "cancelled", "7.0", "900", "c4", null, "false", "70"},
            {"2025-11-03 12:00:00", "Group", "Shop A", "cancelled", "1.0", "100", "c5", null, "true", "70"},
            {"2026-11-04 08:10:00", "Foreign", "Shop X", "cancelled", "500.0", "999", "c9", null, "true", "999"},
    };

    private static String values(java.util.function.Function<String[], String> row) {
        List<String> out = new ArrayList<>();
        for (String[] r : ROWS) {
            out.add(row.apply(r));
        }
        return String.join(",\n  ", out);
    }

    private static String q(String s) {
        return s == null ? "NULL" : "'" + s + "'";
    }

    static List<Engine> engines() {
        Properties pg = new Properties();
        pg.setProperty("user", "capisco");
        pg.setProperty("password", "capisco");
        String pgRel = "SELECT * FROM (VALUES\n  " + values(r -> "(TIMESTAMPTZ '" + r[0] + "+00', " + q(r[1]) + ", " + q(r[2]) + ", "
                + q(r[3]) + ", " + r[4] + ", " + r[5] + ".0, " + q(r[6]) + ", " + q(r[7]) + ", " + r[8] + ", " + q(r[9]) + ")")
                + "\n) AS t(order_ts, region, store, status, amount, processing_ms, customer_hash, email, is_verified, tenant_id)";
        Properties trino = new Properties();
        trino.setProperty("user", "chart-test");
        String trinoRel = "SELECT * FROM (VALUES\n  " + values(r -> "(TIMESTAMP '" + r[0] + " UTC', " + q(r[1]) + ", " + q(r[2]) + ", "
                + q(r[3]) + ", DOUBLE '" + r[4] + "', DOUBLE '" + r[5] + "', " + q(r[6]) + ", CAST(" + q(r[7]) + " AS VARCHAR), "
                + r[8] + ", " + q(r[9]) + ")")
                + "\n) AS t(order_ts, region, store, status, amount, processing_ms, customer_hash, email, is_verified, tenant_id)";
        Properties ch = new Properties();
        ch.setProperty("user", "default");
        ch.setProperty("password", System.getenv().getOrDefault("CHART_LIVE_CH_PASSWORD", ""));
        String chRel = "SELECT toDateTime64(ts, 3, 'UTC') AS order_ts, region, store, status, amount, processing_ms, customer_hash,"
                + " email, is_verified, tenant_id FROM values('ts String, region String, store String, status String,"
                + " amount Float64, processing_ms Float64, customer_hash String, email Nullable(String), is_verified Bool, tenant_id String',\n  "
                + values(r -> "(" + q(r[0]) + ", " + q(r[1]) + ", " + q(r[2]) + ", " + q(r[3]) + ", " + r[4] + ", " + r[5] + ", "
                + q(r[6]) + ", " + q(r[7]) + ", " + r[8] + ", " + q(r[9]) + ")") + ")";
        return List.of(
                new Engine(ChartFixture.POSTGRES, "jdbc:postgresql://localhost:5432/capisco_test", pg, "localhost", 5432, pgRel),
                new Engine(ChartFixture.TRINO, "jdbc:trino://localhost:8085", trino, "localhost", 8085, trinoRel),
                new Engine(ChartFixture.CLICKHOUSE, "jdbc:clickhouse://localhost:18123/default", ch, "localhost", 18123, chRel));
    }

    @TestFactory
    List<DynamicTest> onTheEngines() {
        List<DynamicTest> tests = new ArrayList<>();
        for (Engine e : engines()) {
            tests.add(DynamicTest.dynamicTest(e.driver(), () -> {
                Assumptions.assumeTrue(reachable(e.host(), e.port()), "engine not running locally");
                Assumptions.assumeTrue(!e.driver().equals(ChartFixture.CLICKHOUSE) || !e.props().getProperty("password").isEmpty(),
                        "CHART_LIVE_CH_PASSWORD not set");
                scope.logIn("analyst", Set.of("USER"), 70);
                Connection c;
                try {
                    c = DriverManager.getConnection(e.url(), e.props());
                } catch (java.sql.SQLException notThere) {
                    Assumptions.abort("engine reachable but test database not available: " + notThere.getMessage());
                    return;
                }
                try (c) {
                    check(e, c);
                }
            }));
        }
        return tests;
    }

    private void check(Engine e, Connection c) throws Exception {
        Dataset d = ChartFixture.dataset(e.driver());
        d.setType(Dataset.DatasetType.VIRTUAL);
        d.setQuery(e.relation());
        d.getDataSource().setTenantColumn("tenant_id");
        DatasetSemantics s = DatasetSemanticsService.build(d, List.of());

        // the wall: cancellations per 15 minutes today, last week, band of four weeks, gaps filled
        ChartResult wall = chart(c, d, s, "{'metrics':[{'metric':'cancellations'}],'x':{'column':'order_ts','grain':'15m'},"
                + "'time':{'range':'today'},'timeZone':'Europe/Paris','analysis':{'comparison':{'offsets':['1 week']},"
                + "'band':{'weeks':4,'stat':'minmax'},'fill':'zero'}}");
        assertEquals(96, wall.rowCount(), "a full day of 15-minute buckets");
        Map<String, Object> nine = find(wall, "order_ts", "2026-11-04T09:00:00");
        assertEquals(1.0, num(nine.get("cancellations")), "the foreign tenant's cancellation at 09:10 is not counted");
        assertEquals(1.0, num(nine.get("cancellations__prev_1w")), "28.10. 09:05 Paris, one week earlier");
        assertEquals(0.0, num(nine.get("cancellations__band_lo")));
        assertEquals(1.0, num(nine.get("cancellations__band_hi")), "21.10. 09:10 summer time is the same local slot");
        assertEquals(1.0, wall.rows().stream().mapToDouble(r -> num(r.get("cancellations"))).sum());

        // top 1 tenant by cancellations, the rest as "Other" (71 is below 70, so visible; 999 is not)
        String top = "{'metrics':[{'metric':'cancellations'}],'x':{'column':'order_ts','grain':'day'},'groupBy':['region'],"
                + "'seriesLimit':{'count':1,'otherLabel':'Other'},'time':{'range':'last 30 days'},'timeZone':'Europe/Paris',"
                + "'drill':{'columns':['order_ts','store','amount']}}";
        ChartResult ranked = chart(c, d, s, top);
        assertEquals(Set.of("Group", "Other"), Set.copyOf(ranked.rows().stream().map(r -> String.valueOf(r.get("region"))).toList()));
        assertEquals(1.0, num(ranked.rows().stream().filter(r -> "Other".equals(r.get("region"))).findFirst().orElseThrow()
                .get("cancellations")));

        // drill into Group on 04.11.: the two Group rows of that day, not the foreign one
        ChartPlan drillPlan = plan(s, top);
        List<ChartCompiler.Series> series = ChartCompiler.series(drillPlan, rows(c, scope.scoped(ChartCompiler.seriesSql(drillPlan), d)));
        List<Map<String, Object>> behind = rows(c, scope.scoped(ChartCompiler.drillSql(drillPlan,
                new ChartCompiler.Point("2026-11-04T00:00:00", Map.of("region", "Group")), series), d));
        assertEquals(2, behind.size(), String.valueOf(behind));

        // a KPI against the same day a year ago
        ChartResult kpi = chart(c, d, s, "{'metrics':[{'metric':'orders'},{'id':'customers','column':'customer_hash','aggregate':'count_distinct'}],"
                + "'time':{'range':'yesterday'},'timeZone':'Europe/Paris','analysis':{'comparison':{'offsets':['1 year'],'output':'difference'}}}");
        assertEquals(1, kpi.rowCount());
        assertEquals(1.0, num(kpi.rows().get(0).get("orders")));
        assertEquals(0.0, num(kpi.rows().get(0).get("orders__diff_1y")));
        assertEquals(1.0, num(kpi.rows().get(0).get("customers")));

        // shares per day, a saved ratio and a median
        ChartResult share = chart(c, d, s, "{'metrics':[{'metric':'orders'}],'x':{'column':'order_ts','grain':'day'},'groupBy':['status'],"
                + "'time':{'range':'today'},'timeZone':'Europe/Paris','analysis':{'contribution':{'orientation':'row'}}}");
        assertEquals(1.0, share.rows().stream().mapToDouble(r -> num(r.get("orders__share"))).sum(), 1e-9);
        ChartResult rate = chart(c, d, s, "{'metrics':[{'metric':'cancel_rate'},{'id':'p50','column':'amount','aggregate':'median'}],"
                + "'groupBy':['region'],'time':{'range':'last 30 days'}}");
        Map<String, Object> group = find(rate, "region", "Group");
        assertEquals(0.75, num(group.get("cancel_rate")), 1e-9);
        assertNotNull(group.get("p50"));

        // "continue in SQL" (widget editor): one statement with the answer's names gives the chart's rows - on
        // ClickHouse too, where the time column's alias equals the field name (columns are read as __src."...")
        for (String spec : List.of(
                "{'metrics':[{'metric':'cancellations'},{'id':'revenue','column':'amount','aggregate':'sum'}],"
                        + "'x':{'column':'order_ts','grain':'day'},'groupBy':['region'],'filters':[{'column':'status','op':'=','value':'cancelled'}],"
                        + "'time':{'range':'last 30 days'},'timeZone':'Europe/Paris'}",
                "{'metrics':[{'metric':'orders'}],'x':{'column':'order_ts','grain':'day'},'groupBy':['status'],"
                        + "'time':{'range':'today'},'timeZone':'Europe/Paris','analysis':{'contribution':{'orientation':'row'}}}",
                "{'metrics':[{'id':'revenue','column':'amount','aggregate':'sum'}],'x':{'column':'store'},"
                        + "'sort':[{'by':'revenue','desc':true}],'time':{'range':'last 30 days'}}")) {
            ChartResult expected = chart(c, d, s, spec);
            String page = scope.scoped(ChartCompiler.pageSql(plan(s, spec)), d);
            assertTrue(page.contains("__src.tenant_id IN ('70', '71')"), page);
            List<Map<String, Object>> got = rows(c, page);
            assertEquals(expected.rowCount(), got.size(), page);
            // ties of the sort may come in another order: rows are matched by their x and group values
            for (Map<String, Object> want : expected.rows()) {
                Map<String, Object> row = got.stream().filter(g -> want.entrySet().stream()
                                .filter(cell -> !(cell.getValue() instanceof Number))
                                .allMatch(cell -> String.valueOf(cell.getValue()).equals(String.valueOf(ChartCompiler.value(g, cell.getKey())))))
                        .findFirst().orElseThrow(() -> new AssertionError("no row like " + want + " in " + got + "\n" + page));
                for (Map.Entry<String, Object> cell : want.entrySet()) {
                    if (cell.getValue() instanceof Number n) {
                        assertEquals(n.doubleValue(), num(ChartCompiler.value(row, cell.getKey())), 1e-9, cell.getKey() + " in\n" + page);
                    }
                }
            }
        }
    }

    private static ChartPlan plan(DatasetSemantics s, String spec) {
        return ChartPlanner.plan(ChartFixture.spec(spec), s, Map.of(), ChartFixture.NOW);
    }

    private ChartResult chart(Connection c, Dataset d, DatasetSemantics s, String spec) throws Exception {
        ChartPlan p = plan(s, spec);
        List<ChartCompiler.Series> top = p.seriesLimit() == null ? null
                : ChartCompiler.series(p, rows(c, scope.scoped(ChartCompiler.seriesSql(p), d)));
        String sql = scope.scoped(ChartCompiler.chartSql(p, top), d);
        assertTrue(sql.contains("__src.tenant_id IN ('70', '71')"), sql);
        return ChartPostProcessor.apply(p, rows(c, sql), 0);
    }

    private static List<Map<String, Object>> rows(Connection c, String sql) throws Exception {
        List<Map<String, Object>> out = new ArrayList<>();
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            ResultSetMetaData md = rs.getMetaData();
            while (rs.next()) {
                Map<String, Object> row = new LinkedHashMap<>();
                for (int i = 1; i <= md.getColumnCount(); i++) {
                    row.put(md.getColumnLabel(i), rs.getObject(i));
                }
                out.add(row);
            }
        } catch (Exception ex) {
            throw new AssertionError("The engine refused:\n" + sql, ex);
        }
        return out;
    }

    private static Map<String, Object> find(ChartResult r, String column, String value) {
        return r.rows().stream().filter(x -> value.equals(String.valueOf(x.get(column)))).findFirst()
                .orElseThrow(() -> new AssertionError("no row " + column + "=" + value + " in " + r.rows()));
    }

    private static double num(Object v) {
        assertNotNull(v);
        return ((Number) v).doubleValue();
    }

    private static boolean reachable(String host, int port) {
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress(host, port), 300);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}

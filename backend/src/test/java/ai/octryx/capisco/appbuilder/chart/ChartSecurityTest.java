package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.appbuilder.chart.sql.ChartCompiler;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlan;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlanner;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemanticsService;
import ai.octryx.capisco.tenant.UnfilterableQueryException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * What a chart description may not do: name anything the dataset does not have, smuggle SQL through a name, a label
 * or a value, group by or compare a personal value, or run without the tenant condition on its source.
 */
class ChartSecurityTest {

    private static final String CH = ChartFixture.CLICKHOUSE;
    private final TenantScope scope = new TenantScope();

    @AfterEach
    void out() {
        scope.logOut();
    }

    private static String refusal(String spec) {
        return refusal(spec, Map.of());
    }

    private static String refusal(String spec, Map<String, Object> values) {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> ChartFixture.plan(CH, spec, values));
        return e.getMessage();
    }

    // ------------------------------------------------------------------ fail-closed names

    @ParameterizedTest
    @ValueSource(
            strings = {
                "{'metrics':[{'aggregate':'sum','column':'nope'}]}",
                "{'metrics':[{'aggregate':'count'}],'x':{'column':'order_ts\\\" OR 1=1"
                    + " --','grain':'day'}}",
                "{'metrics':[{'aggregate':'count'}],'groupBy':['store; DROP TABLE x']}",
                "{'metrics':[{'aggregate':'count'}],'filters':[{'column':'secret_col','op':'=','value':1}]}",
                "{'metrics':[{'metric':'not_a_metric'}]}",
                "{'metrics':[{'aggregate':'sum) FROM system.users --','column':'amount'}]}",
                "{'metrics':[{'aggregate':'count'}],'x':{'column':'order_ts','grain':'2 days'}}",
                "{'metrics':[{'aggregate':'count'}],'filters':[{'column':'status','op':'= 1"
                    + " OR','value':'x'}]}",
                "{'metrics':[{'aggregate':'count'}],'sql':'SELECT 1'}",
                "{'metrics':[{'aggregate':'count','id':'m1\\\" FROM x --'}]}",
                "{'metrics':[{'aggregate':'count','format':'%s\\\\'}]}",
                "{'metrics':[{'aggregate':'count'}],'timeZone':'Europe/Paris\\u0027) --'}",
                "{'metrics':[{'aggregate':'count'}],'sort':[{'by':'1; DROP'}]}",
                "{'metrics':[{'aggregate':'count'}],'time':{'range':'last 7 days; DROP'}}",
                "{'metrics':[{'aggregate':'count'}],'filters':[{'column':'processing_ms','op':'>','value':'1"
                    + " OR 1=1'}]}",
                "{'metrics':[{'aggregate':'count'}],'filters':[{'column':'is_verified','op':'=','value':'yes'}]}",
                "{'metrics':[{'aggregate':'count'}],'analysis':{'comparison':{'offsets':['1"
                    + " week'],'output':'actual'}}}"
            })
    @DisplayName("Unknown fields, functions, options, keys and badly typed values are refused")
    void refused(String spec) {
        String why = refusal(spec);
        assertFalse(why.isBlank());
    }

    @Test
    @DisplayName(
            "A label never reaches the SQL; a value with quotes and backslashes stays one literal")
    void labelsAndValues() {
        ChartPlan p =
                ChartFixture.plan(
                        CH,
                        "{'metrics':[{'aggregate':'count','label':'DROP TABLE labels'}],"
                                + "'filters':[{'column':'store','op':'=','param':'m'}]}",
                        Map.of("m", "x' OR '1'='1"));
        String sql = ChartCompiler.chartSql(p, null);
        assertFalse(sql.contains("DROP"), sql);
        assertFalse(sql.contains("'1'='1"), sql);
        assertTrue(sql.contains("\"store\" = unhex('"), "ClickHouse gets a quote as hex: " + sql);
        ChartPlan pg =
                ChartFixture.plan(
                        ChartFixture.POSTGRES,
                        "{'metrics':[{'aggregate':'count'}],"
                                + "'filters':[{'column':'store','op':'=','param':'m'}]}",
                        Map.of("m", "x' OR '1'='1"));
        assertTrue(ChartCompiler.chartSql(pg, null).contains("\"store\" = 'x'' OR ''1''=''1'"));
    }

    @Test
    @DisplayName("A page value that is no scalar, or too many of them, is refused")
    void pageValues() {
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        ChartFixture.plan(
                                CH,
                                "{'metrics':[{'aggregate':'count'}],"
                                        + "'filters':[{'column':'status','op':'in','param':'z'}]}",
                                Map.of("z", Map.of("a", 1))));
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        ChartFixture.plan(
                                CH,
                                "{'metrics':[{'aggregate':'count'}],"
                                        + "'filters':[{'column':'status','op':'in','param':'z'}]}",
                                Map.of("z", java.util.Collections.nCopies(1001, "a"))));
        // a missing optional value drops the filter, a missing required one refuses
        assertTrue(
                ChartFixture.plan(
                                CH,
                                "{'metrics':[{'aggregate':'count'}],'filters':[{'column':'status','op':'=','param':'z'}]}")
                        .filters()
                        .isEmpty());
        assertTrue(
                refusal(
                                "{'metrics':[{'aggregate':'count'}],'filters':[{'column':'status','op':'=','param':'z','required':true}]}")
                        .contains("required"));
    }

    // ------------------------------------------------------------------ personal fields

    @ParameterizedTest
    @ValueSource(
            strings = {
                "{'metrics':[{'aggregate':'count'}],'x':{'column':'customer_hash'}}",
                "{'metrics':[{'aggregate':'count'}],'groupBy':['email']}",
                "{'metrics':[{'aggregate':'count'}],'filters':[{'column':'customer_hash','op':'=','value':'abc'}]}",
                "{'metrics':[{'aggregate':'count'}],'filters':[{'column':'email','op':'like','value':'%@example.com'}]}",
                "{'metrics':[{'aggregate':'count'}],'filters':[{'column':'email','op':'in','values':['a@example.com']}]}",
                "{'metrics':[{'aggregate':'min','column':'email'}]}",
                "{'metrics':[{'aggregate':'max','column':'customer_hash'}]}"
            })
    @DisplayName(
            "A personal field (by privacy decision) is only counted - never an axis, a group or a"
                + " compared value")
    void personalOnlyCounted(String spec) {
        assertTrue(refusal(spec).contains("personal"), spec);
    }

    @Test
    @DisplayName("Counting a personal field and testing it for empty is allowed")
    void personalCounted() {
        ChartPlan p =
                ChartFixture.plan(
                        CH,
                        "{'metrics':[{'aggregate':'count_distinct','column':'customer_hash'},{'aggregate':'count','"
                                + "column':'email'}],'filters':[{'column':'email','op':'is"
                            + " not null'}]}");
        String sql = ChartCompiler.chartSql(p, null);
        assertTrue(sql.contains("COUNT(DISTINCT \"customer_hash\")"), sql);
        assertTrue(sql.contains("\"email\" IS NOT NULL"), sql);
    }

    @Test
    @DisplayName(
            "A field marked personal on the dataset counts as personal too; a broken saved metric"
                + " is not offered")
    void personalByDatasetAndBrokenMetric() {
        Dataset d = ChartFixture.dataset(CH);
        d.getColumns().stream()
                .filter(c -> c.getName().equals("store"))
                .forEach(c -> c.setPersonal(true));
        var m = new ai.octryx.capisco.datamanagement.dataset.model.DatasetMetric();
        m.setName("leak");
        m.setType(ai.octryx.capisco.datamanagement.dataset.model.DatasetMetric.MetricType.CUSTOM);
        m.setExpression("max(email)");
        m.setSourceColumn("*");
        d.addMetric(m);
        var s = DatasetSemanticsService.build(d, ChartFixture.decisions());
        assertTrue(s.field("store").personal());
        assertEquals("dataset", s.field("store").personalSource());
        assertFalse(s.metrics().get("leak").usable());
        assertTrue(s.metrics().get("leak").error().contains("personal"));
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        ChartPlanner.plan(
                                ChartFixture.spec(
                                        "{'metrics':[{'aggregate':'count'}],'groupBy':['store']}"),
                                s,
                                Map.of(),
                                ChartFixture.NOW));
        assertThrows(IllegalArgumentException.class, () -> ChartPlanner.plan(ChartFixture.spec(
                "{'metrics':[{'metric':'leak'}]}"), s, Map.of(), ChartFixture.NOW));
    }

    // ------------------------------------------------------------------ tenant

    private static Dataset tenantDataset(String driver) {
        Dataset d = ChartFixture.dataset(driver);
        d.getDataSource().setTenantColumn("tenant_id");
        return d;
    }

    @Test
    @DisplayName(
            "Every chart statement gets the tenant condition on its source, in the top-level WHERE"
                + " before GROUP BY")
    void tenantConditionOnTheSource() {
        scope.logIn("analyst", Set.of("USER"), 70);
        for (String driver : List.of(ChartFixture.CLICKHOUSE, ChartFixture.POSTGRES, ChartFixture.TRINO)) {
            Dataset d = tenantDataset(driver);
            ChartPlan p =
                    ChartFixture.plan(
                            driver,
                            "{'metrics':[{'metric':'cancellations'}],'x':{'column':'order_ts','grain':'15m'},"
                                + "'groupBy':['region'],'seriesLimit':{'count':2},'time':{'range':'today'},'timeZone':'Europe"
                                        + "/Paris','analysis':{'comparison':{'offsets':['1"
                                + " week']},'band':{'weeks':2}}}");
            List<ChartCompiler.Series> top = List.of(new ChartCompiler.Series(List.of("Group")));
            for (String sql :
                    List.of(
                            ChartCompiler.chartSql(p, top),
                            ChartCompiler.seriesSql(p),
                            ChartCompiler.drillSql(
                                    p,
                                    new ChartCompiler.Point(
                                            "2026-11-04T09:00:00", Map.of("region", "Group")),
                                    top))) {
                String scoped = scope.scoped(sql, d);
                String condition = "__src.tenant_id IN ('70', '71')";
                assertTrue(scoped.contains(condition), driver + ": " + scoped);
                assertFalse(scoped.contains("'999'"), "downward only");
                int at = scoped.indexOf(condition);
                int group = scoped.indexOf("\nGROUP BY");
                assertTrue(group < 0 || at < group, "before GROUP BY: " + scoped);
                assertTrue(at > scoped.indexOf("WHERE"), "inside the top-level WHERE: " + scoped);
            }
        }
    }

    @Test
    @DisplayName(
            "A dataset query (virtual) gets the condition on its alias; a source without tenant"
                + " column is refused")
    void virtualAndUndeclared() {
        scope.logIn("analyst", Set.of("USER"), 70);
        Dataset d = tenantDataset(ChartFixture.POSTGRES);
        d.setType(Dataset.DatasetType.VIRTUAL);
        d.setQuery("SELECT * FROM demo.orders WHERE status <> 'test'");
        var s = DatasetSemanticsService.build(d, ChartFixture.decisions());
        ChartPlan p =
                ChartPlanner.plan(
                        ChartFixture.spec(
                                "{'metrics':[{'aggregate':'count'}],'groupBy':['status']}"),
                        s,
                        Map.of(),
                        ChartFixture.NOW);
        String scoped = scope.scoped(ChartCompiler.chartSql(p, null), d);
        // the table inside the dataset query carries the condition itself: the alias alone could be
        // faked
        assertTrue(
                scoped.contains(
                        "FROM (\n"
                            + "SELECT * FROM (SELECT * FROM demo.orders AS capisco_ts_1 WHERE"
                            + " capisco_ts_1.tenant_id IN ('70', '71')) orders WHERE status <>"
                            + " 'test'\n"
                            + ") AS __src"),
                scoped);
        assertTrue(scoped.contains("WHERE (__src.tenant_id IN ('70', '71'))"), scoped);
        // the privacy decisions reach through the dataset query: customer_hash is still personal
        assertTrue(s.field("customer_hash").personal());

        Dataset undeclared = ChartFixture.dataset(ChartFixture.POSTGRES);
        String sql =
                ChartCompiler.chartSql(
                        ChartFixture.plan(
                                ChartFixture.POSTGRES, "{'metrics':[{'aggregate':'count'}]}"),
                        null);
        assertThrows(UnfilterableQueryException.class, () -> scope.scoped(sql, undeclared));
    }
}

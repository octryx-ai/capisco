package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.appbuilder.chart.sql.ChartCompiler;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlan;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Compiled SQL per dialect and feature, held against reviewed files under
 * src/test/resources/appbuilder/chart/golden/&lt;dialect&gt;/. After a deliberate change run once with
 * CHART_GOLDEN_UPDATE=1 and review the diff.
 */
class ChartCompilerGoldenTest {

    private static final Path GOLDEN = Path.of("src/test/resources/appbuilder/chart/golden");

    /** name, spec, page values, ranking for a top N (null: none) */
    record Case(String name, String spec, Map<String, Object> values, List<ChartCompiler.Series> top) {
    }

    static final List<ChartCompiler.Series> TOP =
            List.of(
                    new ChartCompiler.Series(Arrays.asList("Group")),
                    new ChartCompiler.Series(Arrays.asList("Northwind")),
                    new ChartCompiler.Series(Arrays.asList((Object) null)));

    static List<Case> cases() {
        return List.of(
                new Case(
                        "time-day",
                        "{'metrics':[{'id':'n','aggregate':'count'},{'id':'revenue','column':'amount','aggregate':'sum'}],"
                            + "'x':{'column':'order_ts','grain':'day'},'groupBy':['region'],"
                            + "'filters':[{'column':'status','op':'in','values':['cancelled','pending']},{'column':'proce"
                                    + "ssing_ms','op':'>=','value':600}],'time':{'range':'last"
                            + " 7 days'},'timeZone':'Europe/Paris'}",
                        Map.of(),
                        null),
                new Case(
                        "grain-15m-no-zone",
                        "{'metrics':[{'metric':'cancellations'}],'x':{'column':'order_ts','grain':'15m'},"
                            + "'time':{'range':'today'}}",
                        Map.of(),
                        null),
                new Case(
                        "grain-week-month",
                        "{'metrics':[{'id':'avg_processing','column':'processing_ms','aggregate':'avg'}],'x':{'colu"
                                + "mn':'order_ts','grain':'month'},'time':{'range':'last"
                            + " 3 months'},'timeZone':'Europe/Paris'}",
                        Map.of(),
                        null),
                new Case(
                        "percentiles-distinct",
                        "{'metrics':[{'id':'p95','column':'amount','aggregate':'p95'},"
                            + "{'id':'med','column':'processing_ms','aggregate':'median'},{'id':'customers','column':'cus"
                                    + "tomer_hash','aggregate':'count_distinct'}],'groupBy':['store'],'time':{'range':'last"
                            + " 24 hours'},'rowLimit':100}",
                        Map.of(),
                        null),
                new Case(
                        "saved-ratio",
                        "{'metrics':[{'metric':'cancel_rate'},{'metric':'cancellations'}],"
                            + "'x':{'column':'order_ts','grain':'hour'},'filters':[{'column':'region','op':'=','param':'tenant'}],'time':{'range':'last"
                            + " 24 hours','param':'period'},'timeZone':'Europe/Paris'}",
                        Map.of("tenant", "Group", "period", "last 6 hours"),
                        null),
                new Case(
                        "top-other",
                        "{'metrics':[{'metric':'cancellations'}],'x':{'column':'order_ts','grain':'day'},'groupBy':"
                                + "['region'],'seriesLimit':{'count':3,'metric':'cancellations','rest':'other','otherLabel':'"
                                + "Other'},'time':{'range':'last"
                            + " 30 days'}}",
                        Map.of(),
                        TOP),
                new Case(
                        "top-drop-category",
                        "{'metrics':[{'id':'revenue','column':'amount','aggregate':'sum'}],'x':{'column':'store'},'"
                                + "seriesLimit':{'count':3,'rest':'drop'},'time':{'range':'this"
                            + " month'}}",
                        Map.of(),
                        TOP),
                new Case(
                        "comparison-band",
                        "{'metrics':[{'metric':'cancellations'}],'x':{'column':'order_ts','grain':'15m'},"
                            + "'time':{'range':'today'},'timeZone':'Europe/Paris','analysis':{'comparison':{'offsets':['1"
                            + " week'],'output':'percent'},'band':{'weeks':4,'stat':'quantiles'},'fill':'zero'}}",
                        Map.of(),
                        null),
                new Case(
                        "comparison-year-kpi",
                        "{'metrics':[{'metric':'orders'},{'id':'customers','column':'customer_hash','aggregate':'co"
                                + "unt_distinct'}],'time':{'range':'yesterday'},'timeZone':'Europe/Paris','analysis':{'compar"
                                + "ison':{'offsets':['1"
                            + " day','1 year'],'output':'difference'}}}",
                        Map.of(),
                        null),
                new Case(
                        "contribution-row",
                        "{'metrics':[{'metric':'cancellations'}],'x':{'column':'order_ts','grain':'day'},'groupBy':['status'],'time':{'range':'last"
                            + " 7 days'},'analysis':{'contribution':{'orientation':'row'}}}",
                        Map.of(),
                        null),
                new Case(
                        "contribution-column-category",
                        "{'metrics':[{'id':'revenue','column':'amount','aggregate':'sum'}],'x':{'column':'status'},"
                            + "'groupBy':['region'],'analysis':{'contribution':{'orientation':'column'}},'sort':[{'by':'revenue','desc':true}]}",
                        Map.of(),
                        null),
                new Case(
                        "escaping",
                        "{'metrics':[{'aggregate':'count','label':'x\\u0027); DROP TABLE t;"
                            + " --'}],'groupBy':['store'],'filters':[{'column':'store','op':'like','param':'m'},{'column':'email','op':'is"
                            + " not null'}],'seriesLimit':{'count':2,'otherLabel':'O\\u0027Brien"
                            + " \\\\ Co'}}",
                        Map.of("m", "%Shop' OR 1=1 --\\"),
                        List.of(new ChartCompiler.Series(Arrays.asList("A'B\\C")))));
    }

    @TestFactory
    List<DynamicTest> chartStatements() {
        List<DynamicTest> tests = new ArrayList<>();
        for (String driver : List.of(ChartFixture.CLICKHOUSE, ChartFixture.POSTGRES, ChartFixture.TRINO)) {
            for (Case c : cases()) {
                tests.add(
                        DynamicTest.dynamicTest(
                                c.name() + " · " + driver,
                                () -> {
                                    ChartPlan p = ChartFixture.plan(driver, c.spec(), c.values());
                                    StringBuilder text = new StringBuilder();
                                    if (p.seriesLimit() != null) {
                                        text.append("-- series\n")
                                                .append(ChartCompiler.seriesSql(p))
                                                .append("\n\n-- chart\n");
                                    }
                                    text.append(
                                                    ChartCompiler.chartSql(
                                                            p,
                                                            p.seriesLimit() == null
                                                                    ? null
                                                                    : c.top()))
                                            .append('\n');
                                    golden(p.dialect().name(), c.name(), text.toString());
                                }));
                // the same chart as one SQL page query (widget editor): answer names, qualified
                // columns - or none
                tests.add(
                        DynamicTest.dynamicTest(
                                "page sql · " + c.name() + " · " + driver,
                                () -> {
                                    ChartPlan p = ChartFixture.plan(driver, c.spec(), c.values());
                                    String page = ChartCompiler.pageSql(p);
                                    if (p.seriesLimit() != null || p.shifted()) {
                                        assertNull(
                                                page,
                                                "a top N, comparison or band is no single"
                                                    + " statement");
                                        return;
                                    }
                                    assertFalse(
                                            page.matches("(?s).*\"__(x|g\\d|m\\d).*"),
                                            "internal aliases left in\n" + page);
                                    golden(p.dialect().name(), "page-" + c.name(), page + "\n");
                                }));
            }
            tests.add(
                    DynamicTest.dynamicTest(
                            "drill · " + driver,
                            () -> {
                                ChartPlan p =
                                        ChartFixture.plan(
                                                driver,
                                                "{'metrics':[{'metric':'cancellations'}],'x':{'column':'order_ts','grain':'day'},'groupBy':"
                                                        + "['region'],'seriesLimit':{'count':3},'time':{'range':'last"
                                                    + " 30 days'},'timeZone':'Europe/Paris',"
                                                    + "'drill':{'columns':['order_ts','store','amount','customer_hash'],'limit':50}}");
                                String one =
                                        ChartCompiler.drillSql(
                                                p,
                                                new ChartCompiler.Point(
                                                        "2026-11-02T00:00:00",
                                                        Map.of("region", "Group")),
                                                TOP);
                                String rest =
                                        ChartCompiler.drillSql(
                                                p,
                                                new ChartCompiler.Point(
                                                        "2026-11-02T00:00:00",
                                                        Map.of("region", "Other")),
                                                TOP);
                                golden(
                                        p.dialect().name(),
                                        "drill",
                                        one + "\n\n-- the rest of the top N\n" + rest + "\n");
                            }));
        }
        return tests;
    }

    static void golden(String dialect, String name, String actual) throws IOException {
        Path file = GOLDEN.resolve(dialect).resolve(name + ".sql");
        if ("1".equals(System.getenv("CHART_GOLDEN_UPDATE"))) {
            Files.createDirectories(file.getParent());
            Files.writeString(file, actual, StandardCharsets.UTF_8);
        }
        assertTrue(
                Files.exists(file),
                "no golden file " + file + " - run once with CHART_GOLDEN_UPDATE=1 and review it");
        // a checkout with core.autocrlf may hand the file over with CRLF
        assertEquals(
                Files.readString(file, StandardCharsets.UTF_8).replace("\r\n", "\n"),
                actual,
                "SQL of " + dialect + "/" + name);
    }
}

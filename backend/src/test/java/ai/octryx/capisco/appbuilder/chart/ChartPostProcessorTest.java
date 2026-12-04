package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.appbuilder.chart.post.ChartPostProcessor;
import ai.octryx.capisco.appbuilder.chart.post.ChartResult;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlan;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** The steps after the SQL: fill, rolling, comparison output, band, truncation - on hand-made statement rows. */
class ChartPostProcessorTest {

    private static final String CH = ChartFixture.CLICKHOUSE;

    private static Map<String, Object> row(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    @Test
    @DisplayName("Fill zero gives every series every bucket of the range; previous carries the last value")
    void fill() {
        String spec = "{'metrics':[{'metric':'cancellations'}],'x':{'column':'order_ts','grain':'day'},'groupBy':['status'],"
                + "'time':{'range':'between 2026-11-01 and 2026-11-04'},'timeZone':'Europe/Paris','analysis':{'fill':'%s'}}";
        List<Map<String, Object>> rows = List.of(row("__x", "2026-11-01T00:00:00", "__g1", "cancelled", "__m1", 4),
                row("__x", "2026-11-03T00:00:00", "__g1", "cancelled", "__m1", 6),
                row("__x", "2026-11-02T00:00:00", "__g1", "pending", "__m1", 1));
        ChartResult zero = ChartPostProcessor.apply(ChartFixture.plan(CH, spec.formatted("zero")), rows, 1);
        assertEquals(6, zero.rowCount(), "2 series x 3 days");
        assertEquals(List.of(4, 0, 6), values(zero, "status", "cancelled", "cancellations"));
        assertEquals(List.of(0, 1, 0), values(zero, "status", "pending", "cancellations"));
        ChartResult previous = ChartPostProcessor.apply(ChartFixture.plan(CH, spec.formatted("previous")), rows, 1);
        assertEquals(java.util.Arrays.asList(null, 1, 1), values(previous, "status", "pending", "cancellations"));
        assertEquals(new ChartResult.Range("2026-11-01T00:00:00", "2026-11-04T00:00:00", "Europe/Paris"), zero.range());
    }

    @Test
    @DisplayName("Rolling mean over the filled series, cumulative sum, and the comparison computed on the rolled values")
    void rollingAndComparison() {
        String spec = "{'metrics':[{'metric':'orders'}],'x':{'column':'order_ts','grain':'day'},"
                + "'time':{'range':'between 2026-11-01 and 2026-11-05'},"
                + "'analysis':{'fill':'zero','rolling':{'type':'mean','window':2},'comparison':{'offsets':['1 week'],'output':'percent'}}}";
        List<Map<String, Object>> rows = List.of(row("__x", "2026-11-01T00:00:00", "__m1", 10, "__m1_s1", 5),
                row("__x", "2026-11-02T00:00:00", "__m1", 20, "__m1_s1", 5),
                row("__x", "2026-11-04T00:00:00", "__m1", 30, "__m1_s1", 10));
        ChartResult r = ChartPostProcessor.apply(ChartFixture.plan(CH, spec), rows, 1);
        // filled: 10, 20, 0, 30 -> mean over 2: 10, 15, 10, 15; history 5, 5, 0, 10 -> 5, 5, 2.5, 5
        assertEquals(List.of(10.0, 15.0, 10.0, 15.0), r.rows().stream().map(x -> x.get("orders")).toList());
        assertEquals(List.of(1.0, 2.0, 3.0, 2.0), r.rows().stream().map(x -> x.get("orders__pct_1w")).toList());
        assertFalse(r.rows().get(0).containsKey("orders__s1"), "the history column stays internal");
        ChartResult cum = ChartPostProcessor.apply(ChartFixture.plan(CH, "{'metrics':[{'metric':'orders'}],"
                + "'x':{'column':'order_ts','grain':'day'},'analysis':{'rolling':{'type':'cumsum'}}}"), rows, 1);
        assertEquals(List.of(10.0, 30.0, 60.0), cum.rows().stream().map(x -> x.get("orders")).toList());
    }

    @Test
    @DisplayName("The band takes min/max or quantiles over the same bucket of the earlier weeks")
    void band() {
        String spec = "{'metrics':[{'metric':'cancellations'}],'x':{'column':'order_ts','grain':'15m'},'time':{'range':'today'},"
                + "'analysis':{'band':{'weeks':4,'stat':'%s'}}}";
        List<Map<String, Object>> rows = List.of(row("__x", "2026-11-04T09:00:00", "__m1", 9,
                "__m1_s1", 4, "__m1_s2", 8, "__m1_s3", 2, "__m1_s4", 6));
        ChartResult minmax = ChartPostProcessor.apply(ChartFixture.plan(CH, spec.formatted("minmax")), rows, 1);
        assertEquals(2.0, minmax.rows().get(0).get("cancellations__band_lo"));
        assertEquals(8.0, minmax.rows().get(0).get("cancellations__band_hi"));
        ChartResult q = ChartPostProcessor.apply(ChartFixture.plan(CH, spec.formatted("quantiles")), rows, 1);
        // sorted 2, 4, 6, 8: q 0.1 = 2.6, q 0.9 = 7.4
        assertEquals(2.6, (Double) q.rows().get(0).get("cancellations__band_lo"), 1e-9);
        assertEquals(7.4, (Double) q.rows().get(0).get("cancellations__band_hi"), 1e-9);
        assertEquals(List.of("x", "metric", "bandLow", "bandHigh"), q.columns().stream().map(ChartResult.Column::role).toList());
    }

    @Test
    @DisplayName("One row more than the limit marks the answer truncated and is dropped")
    void truncated() {
        ChartPlan p = ChartFixture.plan(CH, "{'metrics':[{'aggregate':'count'}],'groupBy':['store'],'rowLimit':2}");
        List<Map<String, Object>> rows = new ArrayList<>();
        for (int i = 0; i < 3; i++) rows.add(row("__g1", "m" + i, "__m1", 10 - i));
        ChartResult r = ChartPostProcessor.apply(p, rows, 1);
        assertTrue(r.truncated());
        assertEquals(2, r.rowCount());
    }

    private static List<Object> values(ChartResult r, String group, String value, String metric) {
        return r.rows().stream().filter(x -> value.equals(x.get(group))).map(x -> x.get(metric)).toList();
    }
}

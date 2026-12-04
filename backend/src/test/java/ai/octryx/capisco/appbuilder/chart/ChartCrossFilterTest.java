package ai.octryx.capisco.appbuilder.chart;

import ai.octryx.capisco.appbuilder.chart.post.ChartPostProcessor;
import ai.octryx.capisco.appbuilder.chart.post.ChartResult;
import ai.octryx.capisco.appbuilder.chart.sql.ChartCompiler;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlan;
import ai.octryx.capisco.datamanagement.dataset.semantics.Condition;
import ai.octryx.capisco.datamanagement.dataset.semantics.PersonalFieldException;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Page cross-filters on a chart (the documentation "Cross-Filter"): {@code cf.<field>} page values narrow a
 * chart whose spec says {@code crossFilter: true}, on fields of the same name its dataset has - never on a personal
 * field, and never on a chart that did not opt in.
 */
class ChartCrossFilterTest {

    private static final String CH = ChartFixture.CLICKHOUSE;
    private static final String BY_STORE = "{'metrics':[{'metric':'cancellations'}],'x':{'column':'store'}";

    private static ChartPlan plan(String spec, Map<String, Object> values) {
        return ChartFixture.plan(CH, spec, values);
    }

    private static Map<String, Object> values(Object... kv) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) out.put((String) kv[i], kv[i + 1]);
        return out;
    }

    @Test
    void aChartThatDidNotOptInIgnoresCrossFilters() {
        ChartPlan p = plan(BY_STORE + "}", values("cf.status", "cancelled"));
        assertTrue(p.filters().isEmpty());
        assertNull(p.crossFilter());
    }

    @Test
    void oneValueIsAnEqualsFilterOnTheFieldOfThatName() {
        ChartPlan p = plan(BY_STORE + ",'crossFilter':true}", values("cf.status", "cancelled"));
        assertEquals(List.of(new Condition.Compare("status", "=", "cancelled")), p.filters());
        assertEquals(List.of("status"), p.crossFilter().applied());
        assertTrue(p.crossFilter().ignored().isEmpty());
        assertTrue(ChartCompiler.chartSql(p, null).contains("status"), "the condition is in the statement");
    }

    @Test
    void aListIsAnInFilterAndStaysNextToTheChartsOwnFilters() {
        ChartPlan p = plan(BY_STORE + ",'filters':[{'column':'is_verified','op':'=','value':true}],'crossFilter':true}",
                values("cf.region", List.of("Group", "Contoso")));
        assertEquals(2, p.filters().size());
        assertEquals(new Condition.In("region", false, List.of("Group", "Contoso")), p.filters().get(1));
    }

    @Test
    void numbersAreTypedForTheirField() {
        ChartPlan p = plan(BY_STORE + ",'crossFilter':true}", values("cf.amount", "12.50"));
        Condition.Compare c = (Condition.Compare) p.filters().get(0);
        assertEquals(0, new java.math.BigDecimal("12.50").compareTo((java.math.BigDecimal) c.value()));
    }

    @Test
    void aFieldTheDatasetDoesNotHaveIsIgnoredAndReported() {
        ChartPlan p = plan(BY_STORE + ",'crossFilter':true}", values("cf.country", "DE", "cf.status", "cancelled"));
        assertEquals(List.of("status"), p.crossFilter().applied());
        assertEquals(List.of("country"), p.crossFilter().ignored());
        assertEquals(1, p.filters().size());
    }

    @Test
    void emptyValuesAndSubKeysAreNoFilter() {
        ChartPlan p = plan(BY_STORE + ",'crossFilter':true}",
                values("cf.status", "", "cf.store", List.of(), "cf.order_ts.from", "2026-11-01T00:00:00", "status", "x"));
        assertTrue(p.filters().isEmpty());
        assertTrue(p.crossFilter().applied().isEmpty());
        assertTrue(p.crossFilter().ignored().isEmpty());
    }

    @Test
    void aPersonalFieldIsNeverACrossFilter() {
        PersonalFieldException e = assertThrows(PersonalFieldException.class,
                () -> plan(BY_STORE + ",'crossFilter':true}", values("cf.customer_hash", "abc")));
        assertTrue(e.getMessage().contains("cannot be a cross-filter"), e.getMessage());
        // undecided, personal-looking: refused the same way until somebody decides
        assertThrows(PersonalFieldException.class,
                () -> plan(BY_STORE + ",'crossFilter':true}", values("cf.customer_mobile_phone", "+1")));
    }

    @Test
    void aTimeRangeOnTheChartsOwnRangeFieldReplacesTheRange() {
        ChartPlan p = plan("{'metrics':[{'metric':'cancellations'}],'x':{'column':'order_ts','grain':'hour'},"
                        + "'time':{'range':'last 30 days'},'timeZone':'Europe/Paris','crossFilter':true}",
                values("cf.order_ts", "between 2026-11-01T00:00:00 and 2026-11-02T00:00:00"));
        assertTrue(p.filters().isEmpty());
        assertEquals(Instant.parse("2026-10-31T23:00:00Z"), p.range().window().from());
        assertEquals(Instant.parse("2026-11-01T23:00:00Z"), p.range().window().to());
        assertEquals(List.of("order_ts"), p.crossFilter().applied());
    }

    @Test
    void aTimeRangeOnAnotherTimeFieldIsFromInclusiveToExclusive() {
        // no time range of its own: the cross-filter becomes two conditions
        ChartPlan p = plan(BY_STORE + ",'timeZone':'Europe/Paris','crossFilter':true}",
                values("cf.order_ts", "between 2026-11-01 and 2026-11-02"));
        assertEquals(List.of(new Condition.Compare("order_ts", ">=", Instant.parse("2026-10-31T23:00:00Z")),
                new Condition.Compare("order_ts", "<", Instant.parse("2026-11-01T23:00:00Z"))), p.filters());
    }

    @Test
    void aTimeFieldTakesARangeTextOnly() {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> plan(BY_STORE + ",'crossFilter':true}", values("cf.order_ts", "2026-11-01T00:00:00")));
        assertTrue(e.getMessage().contains("cross-filter 'order_ts'"), e.getMessage());
        assertThrows(IllegalArgumentException.class,
                () -> plan(BY_STORE + ",'crossFilter':true}", values("cf.order_ts", 12)));
    }

    @Test
    void atMostTwentyCrossFilters() {
        Map<String, Object> many = new LinkedHashMap<>();
        for (int i = 0; i < 21; i++) many.put("cf.f" + i, "x");
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> plan(BY_STORE + ",'crossFilter':true}", many));
        assertTrue(e.getMessage().contains("at most 20 cross-filters"), e.getMessage());
    }

    @Test
    void aNameThatCouldCarrySqlIsNoCrossFilterKey() {
        ChartPlan p = plan(BY_STORE + ",'crossFilter':true}", values("cf.status = 1 OR 1", "x", "cf.status;--", "y"));
        assertTrue(p.filters().isEmpty());
        assertTrue(p.crossFilter().ignored().isEmpty());
    }

    @Test
    void theAnswerSaysWhatWasAppliedAndOnlyWhenTheChartTakesCrossFilters() throws Exception {
        ChartPlan on = plan(BY_STORE + ",'crossFilter':true}", values("cf.status", "cancelled", "cf.country", "DE"));
        ChartResult r = ChartPostProcessor.apply(on, List.of(), 3);
        String json = ChartFixture.JSON.writeValueAsString(r);
        assertTrue(json.contains("\"crossFilter\":{\"applied\":[\"status\"],\"ignored\":[\"country\"]}"), json);

        ChartResult off = ChartPostProcessor.apply(plan(BY_STORE + "}", Map.of()), List.of(), 3);
        assertFalse(ChartFixture.JSON.writeValueAsString(off).contains("crossFilter"));
    }

    @Test
    void theDrillOfAFilteredChartIsFilteredToo() {
        ChartPlan p = plan(BY_STORE + ",'crossFilter':true}", values("cf.status", "cancelled"));
        String drill = ChartCompiler.drillSql(p, new ChartCompiler.Point("shop-alpha", Map.of()), null);
        assertTrue(drill.contains("status"), drill);
    }
}

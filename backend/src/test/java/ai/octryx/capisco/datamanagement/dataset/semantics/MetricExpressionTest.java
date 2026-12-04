package ai.octryx.capisco.datamanagement.dataset.semantics;

import ai.octryx.capisco.appbuilder.chart.ChartFixture;
import ai.octryx.capisco.appbuilder.chart.sql.ChartDialect;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.time.ZoneOffset;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** The metric grammar: what it reads, what it refuses, and the SQL a dialect makes of it. */
class MetricExpressionTest {

    private final DatasetSemantics ds = ChartFixture.semantics(ChartFixture.POSTGRES);

    private String sql(String expression, String dialect) {
        MetricExpression.Node n = MetricExpression.check(MetricExpression.resolve(MetricExpression.parse(expression),
                name -> ds.metrics().containsKey(name) ? MetricExpression.parse(ds.metrics().get(name).source()) : null),
                ds::field, ZoneOffset.UTC);
        return ChartDialect.named(dialect).metric(n, null);
    }

    @Test
    @DisplayName("Saved metrics nest; division is floating point and null on a zero denominator")
    void ratio() {
        assertEquals("(CAST(COUNT(CASE WHEN \"status\" = 'cancelled' THEN 1 END) AS DOUBLE PRECISION) / NULLIF(COUNT(*), 0))",
                sql("cancellations / orders", "postgresql"));
        assertEquals("(COUNT(CASE WHEN \"status\" = 'cancelled' THEN 1 END) / NULLIF(COUNT(*), 0))",
                sql("cancellations / orders", "clickhouse"));
        assertEquals("(SUM(CASE WHEN \"status\" IN ('cancelled', 'pending') AND NOT \"is_verified\" = TRUE THEN \"amount\" END) * 100)",
                sql("sum(amount, status in ('cancelled', 'pending') and not is_verified = true) * 100", "postgresql"));
        assertEquals("quantile(0.95)(CASE WHEN \"processing_ms\" >= 600 OR \"status\" = 'x' THEN \"amount\" END)",
                sql("p95(amount, processing_ms >= 600 or status = 'x')", "clickhouse"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "sum(amount", "sum(amount) + ", "drop(amount)", "sum(*)", "avg(status)",
            "sum(amount); select 1", "sum(amount, status = cancelled)", "sum(\"amount\")", "max(email)",
            "count(*, email = 'a@example.com')", "count(*, customer_hash like 'a%')", "unknown_metric * 2", "sum(nope)",
            "count(*, status = 'a' -- comment')", "sum(amount) /* x */"})
    @DisplayName("Syntax errors, unknown names and functions, SQL fragments and personal comparisons are refused")
    void refused(String expression) {
        assertThrows(IllegalArgumentException.class, () -> sql(expression, "postgresql"));
    }

    @Test
    @DisplayName("Metrics that refer to themselves, or nest too deep, are refused")
    void cycles() {
        Map<String, MetricExpression.Node> defs = Map.of("a", MetricExpression.parse("b + 1"), "b", MetricExpression.parse("a * 2"));
        assertTrue(assertThrows(IllegalArgumentException.class,
                () -> MetricExpression.resolve(MetricExpression.parse("a"), defs::get)).getMessage().contains("itself"));
        Map<String, MetricExpression.Node> deep = Map.of("m1", MetricExpression.parse("m2"), "m2", MetricExpression.parse("m3"),
                "m3", MetricExpression.parse("m4"), "m4", MetricExpression.parse("m5"), "m5", MetricExpression.parse("m6"),
                "m6", MetricExpression.parse("count(*)"));
        assertThrows(IllegalArgumentException.class, () -> MetricExpression.resolve(MetricExpression.parse("m1"), deep::get));
    }

    @Test
    @DisplayName("Counting a personal field and testing it for empty works; the old simple metric types read as agg(column)")
    void personalCountsAndLegacy() {
        assertEquals("COUNT(DISTINCT CASE WHEN \"email\" IS NOT NULL THEN \"customer_hash\" END)",
                sql("count_distinct(customer_hash, email is not null)", "trino"));
        var legacy = new ai.octryx.capisco.datamanagement.dataset.model.DatasetMetric();
        legacy.setType(ai.octryx.capisco.datamanagement.dataset.model.DatasetMetric.MetricType.DISTINCT_COUNT);
        legacy.setSourceColumn("store");
        assertEquals("count_distinct(store)", DatasetSemanticsService.definition(legacy));
    }
}

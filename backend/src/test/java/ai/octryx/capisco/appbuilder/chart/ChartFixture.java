package ai.octryx.capisco.appbuilder.chart;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.chart.spec.ChartSpec;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlan;
import ai.octryx.capisco.appbuilder.chart.sql.ChartPlanner;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetColumn;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetMetric;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemanticsService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.privacy.MaskType;
import ai.octryx.capisco.privacy.SqlLineage;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * An orders dataset as the DEMO data has it, built through the real {@link DatasetSemanticsService#build}: the
 * customer hash and the e-mail are personal by privacy decision (not by a flag on the dataset), the store decided not
 * personal, the mobile phone undecided (personal for charts by its name until decided), three saved metrics.
 * "Now" is fixed: Wednesday 04.11.2026 10:15 UTC.
 */
public final class ChartFixture {

    public static final Instant NOW = Instant.parse("2026-11-04T10:15:00Z");
    public static final ObjectMapper JSON = new ObjectMapper();
    public static final String CLICKHOUSE = "com.clickhouse.jdbc.ClickHouseDriver";
    public static final String POSTGRES = "org.postgresql.Driver";
    public static final String TRINO = "io.trino.jdbc.TrinoDriver";

    private ChartFixture() {
    }

    public static Dataset dataset(String driver) {
        DataSource ds = new DataSource();
        ds.setId(7L);
        ds.setName("demo");
        ds.setDriverClass(driver);
        Dataset d = new Dataset();
        d.setId(45L);
        d.setName("DEMO orders");
        d.setType(Dataset.DatasetType.STATIC);
        d.setTableName("demo.orders");
        d.setDataSource(ds);
        d.setDefaultTimeColumn("order_ts");
        column(d, "order_ts", "DateTime64(3, 'UTC')", "Ordered");
        column(d, "region", "LowCardinality(String)", "Region");
        column(d, "store", "String", "Store");
        column(d, "status", "String", "Status");
        column(d, "amount", "Decimal(18, 2)", "Amount");
        column(d, "processing_ms", "Float64", "Processing ms");
        column(d, "customer_hash", "String", "Customer");
        column(d, "email", "Nullable(String)", "E-Mail");
        column(d, "is_verified", "Bool", "Verified");
        column(d, "customer_mobile_phone", "Nullable(String)", "Mobile"); // nobody decided on it - looks like a phone
        metric(d, "cancellations", "count(*, status = 'cancelled')", "Cancellations", "integer");
        metric(d, "orders", "count(*)", "Orders", "integer");
        metric(d, "cancel_rate", "cancellations / orders", "Cancellation rate", "percent");
        return d;
    }

    /** The privacy decisions on the source: customer hash and e-mail are personal, the store explicitly not. */
    public static List<SqlLineage.Classified> decisions() {
        return List.of(new SqlLineage.Classified("demo.orders", "customer_hash", MaskType.FULL),
                new SqlLineage.Classified("demo.orders", "email", MaskType.EMAIL),
                new SqlLineage.Classified("demo.orders", "store", null));
    }

    public static DatasetSemantics semantics(String driver) {
        return DatasetSemanticsService.build(dataset(driver), decisions());
    }

    public static ChartSpec spec(String json) {
        try {
            return ChartSpec.read(JSON.readTree(json.replace('\'', '"')));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    public static JsonNode tree(String json) {
        try {
            return JSON.readTree(json.replace('\'', '"'));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    /** A plan of a spec written with single quotes (they become double quotes - no value of these specs has one). */
    public static ChartPlan plan(String driver, String json) {
        return plan(driver, json, Map.of());
    }

    public static ChartPlan plan(String driver, String json, Map<String, Object> values) {
        return ChartPlanner.plan(spec(json), semantics(driver), values, NOW);
    }

    private static void column(Dataset d, String name, String type, String label) {
        DatasetColumn c = new DatasetColumn();
        c.setName(name);
        c.setDataType(type);
        c.setDisplayName(label);
        c.setActive(true);
        c.setDisplayOrder(d.getColumns().size());
        d.addColumn(c);
    }

    private static void metric(Dataset d, String name, String expression, String label, String format) {
        DatasetMetric m = new DatasetMetric();
        m.setName(name);
        m.setType(DatasetMetric.MetricType.CUSTOM);
        m.setExpression(expression);
        m.setSourceColumn("*");
        m.setDisplayName(label);
        m.setFormat(format);
        m.setDisplayOrder(d.getMetrics().size());
        d.addMetric(m);
    }
}

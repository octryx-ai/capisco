package ai.octryx.capisco.datamanagement.advisor;

import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The advisor asks each engine in its own words and reads the answer as text. */
class QueryPlanAdvisorEngineTest {

    private final DatasetQueryService barrier = new DatasetQueryService(
            null, null, null, null, null, null, null, null, null, null);
    private final List<String> sent = new ArrayList<>();

    private QueryPlanAdvisor advisor(List<Map<String, Object>> answer) {
        DirectQueryService queries = new DirectQueryService(null, null) {
            @Override
            public List<Map<String, Object>> query(DataSource ds, String sql) {
                sent.add(sql);
                return answer;
            }
        };
        return new QueryPlanAdvisor(queries, barrier);
    }

    private static DataSource source(String name, String driver) {
        DataSource ds = new DataSource();
        ds.setName(name);
        ds.setDriverClass(driver);
        return ds;
    }

    @Test
    @DisplayName("ClickHouse: EXPLAIN PLAN indexes = 1, plan text, engine, not measurable, advice")
    void clickhouse() {
        List<Map<String, Object>> rows = new ArrayList<>();
        for (String line : List.of("Expression ((Projection + Before ORDER BY))",
                "  ReadFromMergeTree (db.event)", "  Indexes:", "    PrimaryKey", "      Keys:",
                "        tenant_id", "      Condition: true", "      Parts: 4/4",
                "      Granules: 1100/1100")) {
            rows.add(Map.of("explain", line));
        }
        Map<String, Object> out = advisor(rows).advise(
                source("Analytics ClickHouse", "com.clickhouse.jdbc.ClickHouseDriver"),
                "SELECT * FROM db.event WHERE status = 'X'", false, "Dataset 8");
        assertEquals(List.of("EXPLAIN PLAN indexes = 1 SELECT * FROM db.event WHERE status = 'X'"), sent);
        assertEquals("ClickHouse", out.get("engine"));
        assertEquals(false, out.get("measurable"));
        assertEquals(9, ((List<?>) out.get("planText")).size());
        List<?> advice = (List<?>) out.get("advice");
        assertEquals(1, advice.size());
        assertEquals("Reads the whole table", ((Map<?, ?>) advice.get(0)).get("title"));
        assertTrue(String.valueOf(out.get("note")).contains("no measured plan"));
    }

    @Test
    @DisplayName("ClickHouse refuses a measured plan before anything reaches the database")
    void clickhouseMeasuredRefused() {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> advisor(List.of()).advise(source("Analytics ClickHouse", "com.clickhouse.jdbc.ClickHouseDriver"),
                        "SELECT 1", true, null));
        assertTrue(e.getMessage().contains("no measured plan"), e.getMessage());
        assertTrue(sent.isEmpty());
    }

    @Test
    @DisplayName("Trino: its own EXPLAIN, the text split into lines, no recommendations claimed")
    void trino() {
        Map<String, Object> out = advisor(List.of(Map.of("Query Plan", "Fragment 0 [SINGLE]\n    Output[a]\n")))
                .advise(source("lake", "io.trino.jdbc.TrinoDriver"), "SELECT a FROM t", true, null);
        assertEquals(List.of("EXPLAIN ANALYZE SELECT a FROM t"), sent);
        assertEquals("Trino", out.get("engine"));
        assertEquals(true, out.get("measurable"));
        assertEquals(List.of("Fragment 0 [SINGLE]", "    Output[a]"), out.get("planText"));
        assertTrue(((List<?>) out.get("advice")).isEmpty());
        assertTrue(String.valueOf(out.get("message")).contains("no automatic recommendations"));
    }

    @Test
    @DisplayName("Another engine: a clear refusal, nothing sent")
    void other() {
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class,
                () -> advisor(List.of()).advise(source("cache", "com.mysql.cj.jdbc.Driver"),
                        "SELECT 1", false, null));
        assertTrue(e.getMessage().contains("not a SQL database that can show a query plan"), e.getMessage());
        assertTrue(sent.isEmpty());
    }

    @Test
    @DisplayName("A write is refused on ClickHouse too, before any plan is asked for")
    void writeRefused() {
        assertThrows(IllegalArgumentException.class,
                () -> advisor(List.of()).advise(source("ch", "clickhouse"),
                        "ALTER TABLE t DELETE WHERE 1", false, null));
        assertTrue(sent.isEmpty());
    }
}

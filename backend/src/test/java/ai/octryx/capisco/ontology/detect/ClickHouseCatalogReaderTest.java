package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** What the ClickHouse reader asks and how it reads keys, with the answers of a recorded ClickHouse. */
class ClickHouseCatalogReaderTest {

    private final List<String> asked = new ArrayList<>();
    private final List<Object[]> bound = new ArrayList<>();

    private SourceQueries recorded(Map<String, List<Map<String, Object>>> answers) {
        DataSource source = new DataSource();
        source.setName("plant");
        source.setDatabase("plant");
        return new SourceQueries(null, source, null, null, () -> false) {
            @Override
            public List<Map<String, Object>> rows(String sql, Object... parameters) {
                asked.add(sql);
                bound.add(parameters);
                return answers.entrySet().stream().filter(e -> sql.contains(e.getKey())).map(Map.Entry::getValue).findFirst()
                        .orElse(List.of());
            }
        };
    }

    private static Map<String, Object> column(String table, String name, String type) {
        return Map.of("table_name", table, "column_name", name, "type_name", type);
    }

    @Test
    void theTableSubqueryDoesNotReferToTheOuterQuery() {
        new ClickHouseCatalogReader().read(recorded(Map.of()));
        String columns = asked.get(0);
        String subquery = columns.substring(columns.indexOf("(SELECT"), columns.indexOf(") ORDER BY"));
        assertFalse(subquery.contains("c."), "ClickHouse refuses a correlated subquery: " + subquery);
        assertArrayEquals(new Object[]{"plant", "plant"}, bound.get(0));
    }

    @Test
    void aUniqueOneColumnSortingKeyIsTheKeyAndATimeOrRepeatedOneIsNot() {
        SchemaSnapshot snapshot = new ClickHouseCatalogReader().read(recorded(Map.of(
                "AS column_name", List.of(column("machines", "asset_id", "UInt32"), column("machines", "power_kw", "Float64"),
                        column("events", "occurred_at", "DateTime"), column("events", "kind", "String"),
                        column("visits", "customer_id", "UInt32")),
                "AS primary_key", List.of(Map.of("table_name", "machines", "primary_key", "asset_id"),
                        Map.of("table_name", "events", "primary_key", "occurred_at"),
                        Map.of("table_name", "visits", "primary_key", "customer_id")),
                "FROM \"machines\"", List.of(Map.of("n", 24L, "u", 24L)),
                "FROM \"visits\"", List.of(Map.of("n", 30L, "u", 12L)))));
        assertEquals(List.of("asset_id"), table(snapshot, "machines").primaryKey());
        assertEquals(List.of(), table(snapshot, "events").primaryKey(), "a time sorting key is no key");
        assertEquals(List.of(), table(snapshot, "visits").primaryKey(), "a repeated sorting key is no key");
        assertTrue(asked.stream().noneMatch(sql -> sql.contains("\"events\"")), "no uniqueness check for a time column");
        assertFalse(snapshot.declaresKeys());
    }

    private static SchemaSnapshot.Table table(SchemaSnapshot snapshot, String name) {
        return snapshot.tables().stream().filter(t -> t.name().equals(name)).findFirst().orElseThrow();
    }
}

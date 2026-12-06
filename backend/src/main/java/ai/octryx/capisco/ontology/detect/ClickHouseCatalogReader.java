package ai.octryx.capisco.ontology.detect;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * ClickHouse declares no foreign keys, and its primary key is a sorting key that need not be unique. A one-column
 * sorting key counts as the table's key once a bounded sample holds no value twice; other keys come from names.
 */
public class ClickHouseCatalogReader implements CatalogReader {

    /** Rows a uniqueness check reads at most. */
    static final int KEY_SAMPLE = 100_000;

    /** The table list is a subquery of its own: ClickHouse refuses a subquery that refers to the outer query. */
    static final String COLUMNS = "SELECT c.database AS schema_name, c.table AS table_name, c.name AS column_name,"
            + " c.type AS type_name FROM system.columns c WHERE c.database = %1$s AND c.table IN"
            + " (SELECT t.name FROM system.tables t WHERE t.database = %1$s AND t.engine NOT LIKE '%%View'"
            + " AND NOT t.is_temporary) ORDER BY c.table, c.position";
    static final String SORTING_KEYS = "SELECT t.name AS table_name, t.primary_key AS primary_key FROM system.tables t"
            + " WHERE t.database = %s AND t.engine NOT LIKE '%%View' AND NOT t.is_temporary";

    @Override
    public SchemaSnapshot read(SourceQueries queries) {
        String database = queries.source().getDatabase();
        boolean named = database != null && !database.isBlank();
        String where = named ? "?" : "currentDatabase()";
        List<Map<String, Object>> rows = queries.rows(String.format(COLUMNS, where),
                named ? new Object[]{database, database} : new Object[0]);
        Map<String, String> sortingKeys = new HashMap<>();
        for (Map<String, Object> row : queries.rows(String.format(SORTING_KEYS, where), named ? new Object[]{database} : new Object[0])) {
            sortingKeys.put(CatalogReader.text(row, "table_name"), CatalogReader.text(row, "primary_key"));
        }
        List<SchemaSnapshot.Table> tables = new ArrayList<>();
        CatalogReader.columnsByTable(rows.stream().map(r -> {
            Map<String, Object> copy = new HashMap<>(r);
            copy.put("schema_name", null);
            return copy;
        }).toList(), null).forEach((name, columns) -> {
            SchemaSnapshot.Table table = new SchemaSnapshot.Table(null, name, columns, List.of(), List.of());
            String key = sortingKeys.get(name);
            tables.add(uniqueKey(queries, table, key) ? new SchemaSnapshot.Table(null, name, columns, List.of(
                    table.column(key).orElseThrow().name()), List.of()) : table);
        });
        return new SchemaSnapshot(false, tables, List.of());
    }

    /** A plain, non-time column as the whole sorting key, holding no value twice in a bounded, non-empty sample. */
    private static boolean uniqueKey(SourceQueries queries, SchemaSnapshot.Table table, String key) {
        if (key == null || key.isBlank() || table.column(key.trim()).isEmpty()) return false;
        SchemaSnapshot.Column column = table.column(key.trim()).get();
        if (column.isTime()) return false;
        String c = SourceQueries.quote(column.name());
        List<Map<String, Object>> counted = queries.rows("SELECT count() AS n, uniqExact(" + c + ") AS u FROM (SELECT " + c
                + " FROM " + SourceQueries.quoteTable(table) + " LIMIT " + KEY_SAMPLE + ")");
        if (counted.isEmpty()) return false;
        Object n = counted.get(0).get("n");
        Object u = counted.get(0).get("u");
        return n instanceof Number rows && u instanceof Number distinct && rows.longValue() > 0
                && rows.longValue() == distinct.longValue();
    }
}

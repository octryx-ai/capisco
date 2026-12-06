package ai.octryx.capisco.ontology.detect;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** ClickHouse declares neither unique keys nor foreign keys: only tables and columns are read, keys come from names. */
public class ClickHouseCatalogReader implements CatalogReader {

    static final String COLUMNS = "SELECT c.database AS schema_name, c.table AS table_name, c.name AS column_name,"
            + " c.type AS type_name FROM system.columns c WHERE c.database = %s AND c.table IN"
            + " (SELECT t.name FROM system.tables t WHERE t.database = c.database AND t.engine NOT LIKE '%%View'"
            + " AND NOT t.is_temporary) ORDER BY c.table, c.position";

    @Override
    public SchemaSnapshot read(SourceQueries queries) {
        String database = queries.source().getDatabase();
        boolean named = database != null && !database.isBlank();
        List<Map<String, Object>> rows = queries.rows(String.format(COLUMNS, named ? "?" : "currentDatabase()"),
                named ? new Object[]{database} : new Object[0]);
        List<SchemaSnapshot.Table> tables = new ArrayList<>();
        CatalogReader.columnsByTable(rows.stream().map(r -> {
            Map<String, Object> copy = new java.util.HashMap<>(r);
            copy.put("schema_name", null);
            return copy;
        }).toList(), null).forEach((name, columns) ->
                tables.add(new SchemaSnapshot.Table(null, name, columns, List.of(), List.of())));
        return new SchemaSnapshot(false, tables, List.of());
    }
}

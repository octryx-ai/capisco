package ai.octryx.capisco.ontology.detect;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Reads tables, keys and foreign keys of one kind of database through monitored catalog queries. */
public interface CatalogReader {

    SchemaSnapshot read(SourceQueries queries);

    /** The reader for the data source's driver; PostgreSQL unless the driver or URL names ClickHouse. */
    static CatalogReader forSource(String driverClass, String url) {
        String d = (driverClass + " " + url).toLowerCase(Locale.ROOT);
        return d.contains("clickhouse") ? new ClickHouseCatalogReader() : new PostgresCatalogReader();
    }

    /** Groups catalog rows ({@code schema_name}, {@code table_name}, {@code column_name}, {@code type_name}) by table. */
    static Map<String, List<SchemaSnapshot.Column>> columnsByTable(List<Map<String, Object>> rows, String defaultSchema) {
        Map<String, List<SchemaSnapshot.Column>> out = new LinkedHashMap<>();
        for (Map<String, Object> row : rows) {
            String key = tableKey(text(row, "schema_name"), text(row, "table_name"), defaultSchema);
            out.computeIfAbsent(key, k -> new ArrayList<>())
                    .add(new SchemaSnapshot.Column(text(row, "column_name"), text(row, "type_name")));
        }
        return out;
    }

    /** "schema.table", or the bare table in the default schema. */
    static String tableKey(String schema, String table, String defaultSchema) {
        return schema == null || schema.equals(defaultSchema) ? table : schema + "." + table;
    }

    static String text(Map<String, Object> row, String column) {
        Object value = row.get(column);
        return value == null ? null : String.valueOf(value);
    }
}

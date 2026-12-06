package ai.octryx.capisco.ontology.detect;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.ontology.detect.CatalogReader.tableKey;
import static ai.octryx.capisco.ontology.detect.CatalogReader.text;

/** PostgreSQL: columns, primary keys, unique indexes and foreign keys from pg_catalog, three queries in all. */
public class PostgresCatalogReader implements CatalogReader {

    private static final String SCHEMAS_ALL = "n.nspname NOT IN ('information_schema') AND left(n.nspname, 3) <> 'pg_'";

    static final String COLUMNS = "SELECT n.nspname AS schema_name, c.relname AS table_name, a.attname AS column_name,"
            + " format_type(a.atttypid, a.atttypmod) AS type_name FROM pg_attribute a"
            + " JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace"
            + " WHERE c.relkind IN ('r', 'p') AND NOT c.relispartition AND a.attnum > 0 AND NOT a.attisdropped AND %s"
            + " ORDER BY n.nspname, c.relname, a.attnum";

    static final String KEYS = "SELECT n.nspname AS schema_name, c.relname AS table_name, i.relname AS index_name,"
            + " x.indisprimary AS is_primary, a.attname AS column_name FROM pg_index x"
            + " JOIN pg_class c ON c.oid = x.indrelid JOIN pg_class i ON i.oid = x.indexrelid"
            + " JOIN pg_namespace n ON n.oid = c.relnamespace"
            + " JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = ANY(x.indkey)"
            + " WHERE x.indisunique AND x.indpred IS NULL AND x.indexprs IS NULL AND %s"
            + " ORDER BY n.nspname, c.relname, i.relname, a.attnum";

    static final String FOREIGN_KEYS = "SELECT n.nspname AS schema_name, sc.relname AS table_name, con.conname AS name,"
            + " sa.attname AS source_column, tn.nspname AS target_schema, tc.relname AS target_table,"
            + " ta.attname AS target_column, cardinality(con.conkey) AS width FROM pg_constraint con"
            + " JOIN pg_class sc ON sc.oid = con.conrelid JOIN pg_namespace n ON n.oid = sc.relnamespace"
            + " JOIN pg_class tc ON tc.oid = con.confrelid JOIN pg_namespace tn ON tn.oid = tc.relnamespace"
            + " JOIN pg_attribute sa ON sa.attrelid = con.conrelid AND sa.attnum = con.conkey[1]"
            + " JOIN pg_attribute ta ON ta.attrelid = con.confrelid AND ta.attnum = con.confkey[1]"
            + " WHERE con.contype = 'f' AND %s ORDER BY n.nspname, sc.relname, con.conname";

    @Override
    public SchemaSnapshot read(SourceQueries queries) {
        String configured = queries.source().getSchema();
        boolean oneSchema = configured != null && !configured.isBlank();
        String filter = oneSchema ? "n.nspname = ?" : SCHEMAS_ALL;
        Object[] parameters = oneSchema ? new Object[]{configured} : new Object[0];
        String defaultSchema = oneSchema ? configured : "public";

        Map<String, List<SchemaSnapshot.Column>> columns = CatalogReader.columnsByTable(
                queries.rows(String.format(COLUMNS, filter), parameters), defaultSchema);
        Map<String, List<String>> primary = new LinkedHashMap<>();
        Map<String, Map<String, List<String>>> unique = new LinkedHashMap<>();
        for (Map<String, Object> row : queries.rows(String.format(KEYS, filter), parameters)) {
            String table = tableKey(text(row, "schema_name"), text(row, "table_name"), defaultSchema);
            if (Boolean.TRUE.equals(row.get("is_primary"))) {
                primary.computeIfAbsent(table, k -> new ArrayList<>()).add(text(row, "column_name"));
            } else {
                unique.computeIfAbsent(table, k -> new LinkedHashMap<>())
                        .computeIfAbsent(text(row, "index_name"), k -> new ArrayList<>()).add(text(row, "column_name"));
            }
        }
        Map<String, SchemaSnapshot.Table> tables = new LinkedHashMap<>();
        columns.forEach((key, list) -> {
            int dot = key.indexOf('.');
            tables.put(key, new SchemaSnapshot.Table(dot < 0 ? null : key.substring(0, dot),
                    dot < 0 ? key : key.substring(dot + 1), list, primary.getOrDefault(key, List.of()),
                    new ArrayList<>(unique.getOrDefault(key, Map.of()).values())));
        });
        List<SchemaSnapshot.ForeignKey> foreignKeys = new ArrayList<>();
        for (Map<String, Object> row : queries.rows(String.format(FOREIGN_KEYS, filter), parameters)) {
            if (row.get("width") instanceof Number width && width.intValue() != 1) continue;
            SchemaSnapshot.Table source = tables.get(tableKey(text(row, "schema_name"), text(row, "table_name"), defaultSchema));
            SchemaSnapshot.Table target = tables.get(tableKey(text(row, "target_schema"), text(row, "target_table"), defaultSchema));
            if (source != null && target != null) {
                foreignKeys.add(new SchemaSnapshot.ForeignKey(source, text(row, "source_column"), target,
                        text(row, "target_column")));
            }
        }
        return new SchemaSnapshot(true, new ArrayList<>(tables.values()), foreignKeys);
    }
}

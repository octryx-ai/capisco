package ai.octryx.capisco.ontology.detect;

import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * What detection read from a data source's catalog. {@code declaresKeys} is false for databases without primary
 * keys and foreign keys (ClickHouse), where keys are inferred from names instead.
 */
public record SchemaSnapshot(boolean declaresKeys, List<Table> tables, List<ForeignKey> foreignKeys) {

    public SchemaSnapshot {
        tables = List.copyOf(tables);
        foreignKeys = List.copyOf(foreignKeys);
    }

    /** {@code schema} is null for the data source's default schema, so the table is referenced by its bare name. */
    public record Table(String schema, String name, List<Column> columns, List<String> primaryKey,
                        List<List<String>> uniqueKeys) {
        public Table {
            columns = List.copyOf(columns);
            primaryKey = List.copyOf(primaryKey);
            uniqueKeys = uniqueKeys.stream().map(List::copyOf).toList();
        }

        public String ref() {
            return schema == null ? name : schema + "." + name;
        }

        public Optional<Column> column(String columnName) {
            return columns.stream().filter(c -> c.name().equalsIgnoreCase(columnName)).findFirst();
        }

        /** A primary key or unique index of exactly this one column. */
        public boolean isUnique(String columnName) {
            return List.of(columnName).equals(primaryKey)
                    || uniqueKeys.stream().anyMatch(k -> k.size() == 1 && k.get(0).equalsIgnoreCase(columnName));
        }
    }

    /** {@code type} is the database's own type name in lower case. */
    public record Column(String name, String type) {
        public Column {
            type = type == null ? "" : type.toLowerCase(Locale.ROOT);
        }

        public boolean isTime() {
            return type.contains("timestamp") || type.contains("date") || type.startsWith("time");
        }

        public boolean isText() {
            return type.contains("char") || type.contains("text") || type.contains("string");
        }

        public boolean isNumeric() {
            return type.matches(".*(int|numeric|decimal|double|real|float|money|number).*");
        }
    }

    public record ForeignKey(Table source, String sourceColumn, Table target, String targetColumn) { }
}

package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.OntologyNames;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

/**
 * Builds every statement of the object runtime from the published model. Names come only from the model and are
 * checked as plain identifiers; every value the caller supplies is a bound parameter.
 */
public final class ObjectSql {

    /** A statement and its parameters, in placeholder order. */
    public record Statement(String sql, List<Object> parameters) { }

    /** Rows whose column holds one of the values (the values of a concept and its narrower concepts, say). */
    public record Filter(String column, List<Object> values) { }

    private ObjectSql() {
    }

    /** The rows of a dataset as a derived table named {@code o}: its table, or its own query. */
    static String from(DatasetRef dataset) {
        if (dataset.tableName() != null && !dataset.tableName().isBlank()) {
            if (!OntologyNames.isTable(dataset.tableName())) {
                throw new IllegalStateException("Dataset '" + dataset.name() + "' has no plain table name.");
            }
            return "FROM " + dataset.tableName() + " o";
        }
        if (dataset.query() == null || dataset.query().isBlank()) {
            throw new IllegalStateException("Dataset '" + dataset.name() + "' has neither a table nor a query.");
        }
        return "FROM (" + dataset.query().trim().replaceAll(";\\s*$", "") + ") o";
    }

    static String column(String name) {
        if (!OntologyNames.isColumn(name)) throw new IllegalStateException("Not a plain column name: " + name);
        return "o.\"" + name + "\"";
    }

    private static String select(Collection<String> columns) {
        return "SELECT " + new LinkedHashSet<>(columns).stream().map(ObjectSql::column).collect(Collectors.joining(", "));
    }

    /** One object by its key, the id from the address read as the key column's type. */
    public static Statement byKey(DatasetRef dataset, Collection<String> columns, String keyColumn, String id) {
        return where(dataset, columns, keyColumn, List.of(id), "");
    }

    /** Every key of a dataset, for narrowing another dataset's rows to them. */
    public static Statement keys(DatasetRef dataset, String keyColumn) {
        return new Statement(select(List.of(keyColumn)) + " " + from(dataset), List.of());
    }

    /** Objects whose title contains the term, or whose key is the term. */
    public static Statement search(DatasetRef dataset, String keyColumn, String titleColumn, String term) {
        return search(dataset, keyColumn, titleColumn, term, List.of(), List.of());
    }

    /**
     * Objects matching the term (all when it is blank) and every filter, by title, with extra columns for the result
     * list. A filter without values matches nothing.
     */
    public static Statement search(DatasetRef dataset, String keyColumn, String titleColumn, String term,
                                   List<Filter> filters, Collection<String> extra) {
        StringBuilder sql = new StringBuilder("SELECT " + column(keyColumn) + " AS object_id, " + column(titleColumn) + " AS object_title");
        for (String c : new LinkedHashSet<>(extra)) {
            if (!c.equalsIgnoreCase(keyColumn) && !c.equalsIgnoreCase(titleColumn)) sql.append(", ").append(column(c));
        }
        List<Object> bound = new ArrayList<>();
        sql.append(" ").append(from(dataset)).append(conditions(dataset, keyColumn, titleColumn, term, filters, bound));
        sql.append(" ORDER BY ").append(column(titleColumn));
        return new Statement(sql.toString(), bound);
    }

    /** How many objects per value of a column, among those matching the term and the filters. */
    public static Statement facet(DatasetRef dataset, String groupColumn, String keyColumn, String titleColumn,
                                  String term, List<Filter> filters) {
        List<Object> bound = new ArrayList<>();
        String where = conditions(dataset, keyColumn, titleColumn, term, filters, bound);
        return new Statement("SELECT " + column(groupColumn) + " AS facet_value, COUNT(*) AS facet_count " + from(dataset)
                + where + " GROUP BY " + column(groupColumn), bound);
    }

    /** How many rows hold one of the values in the column. */
    public static Statement count(DatasetRef dataset, String column, List<Object> values) {
        Statement in = where(dataset, List.of(column), column, values, "");
        String condition = in.sql().substring(in.sql().indexOf(" WHERE "));
        return new Statement("SELECT COUNT(*) AS object_count " + from(dataset) + condition, in.parameters());
    }

    private static String conditions(DatasetRef dataset, String keyColumn, String titleColumn, String term,
                                     List<Filter> filters, List<Object> bound) {
        List<String> parts = new ArrayList<>();
        if (term != null && !term.isBlank()) {
            String like = "%" + term.toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            parts.add("(LOWER(CAST(" + column(titleColumn) + " AS VARCHAR)) LIKE ? OR CAST(" + column(keyColumn) + " AS VARCHAR) = ?)");
            bound.add(like);
            bound.add(term);
        }
        for (Filter f : filters) {
            if (f.values().isEmpty()) {
                parts.add("1 = 0");
                continue;
            }
            Statement in = where(dataset, List.of(f.column()), f.column(), f.values(), "");
            parts.add("(" + in.sql().substring(in.sql().indexOf(" WHERE ") + 7) + ")");
            bound.addAll(in.parameters());
        }
        return parts.isEmpty() ? "" : " WHERE " + String.join(" AND ", parts);
    }

    /** Rows whose column holds one of the values. */
    public static Statement whereIn(DatasetRef dataset, Collection<String> columns, String column, List<Object> values) {
        return where(dataset, columns, column, values, "");
    }

    /** The events of one object, newest first. */
    public static Statement timeline(DatasetRef dataset, Collection<String> columns, String objectColumn,
                                     String timeColumn, Object value) {
        return where(dataset, columns, objectColumn, List.of(value), " ORDER BY " + column(timeColumn) + " DESC");
    }

    /**
     * The values bound as numbers when they are numbers (or number text for a numeric column), else as text, with the
     * column cast to text unless it is a text column; the query service binds numbers, text and booleans only.
     */
    private static Statement where(DatasetRef dataset, Collection<String> columns, String column, List<Object> values,
                                   String tail) {
        String type = dataset.columnType(column);
        List<Object> numbers = values.stream().map(v -> number(v, type)).toList();
        boolean numeric = numbers.stream().allMatch(v -> v instanceof Number);
        List<Object> bound = numeric ? numbers : values.stream().map(v -> (Object) String.valueOf(v)).toList();
        String target = numeric || isText(type) ? column(column) : "CAST(" + column(column) + " AS VARCHAR)";
        String marks = String.join(", ", Collections.nCopies(bound.size(), "?"));
        String condition = bound.size() == 1 ? target + " = ?" : target + " IN (" + marks + ")";
        return new Statement(select(columns) + " " + from(dataset) + " WHERE " + condition + tail, bound);
    }

    static Object number(Object value, String dataType) {
        if (value instanceof Number) return value;
        String type = dataType == null ? "" : dataType.toLowerCase(Locale.ROOT);
        if (!(value instanceof String text) || !type.matches(".*(int|serial|numeric|decimal|number).*")) return value;
        try {
            return type.matches(".*(int|serial).*") ? (Object) Long.parseLong(text.trim()) : new BigDecimal(text.trim());
        } catch (NumberFormatException notANumber) {
            return value;
        }
    }

    private static boolean isText(String dataType) {
        String type = dataType == null ? "" : dataType.toLowerCase(Locale.ROOT);
        return type.contains("char") || type.contains("text") || type.contains("string");
    }
}

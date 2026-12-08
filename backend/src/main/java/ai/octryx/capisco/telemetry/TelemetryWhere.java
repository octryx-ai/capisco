package ai.octryx.capisco.telemetry;

import ai.octryx.capisco.moduleapi.telemetry.TelemetryQuery;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Turns the fields a page filters on into expressions of a dataset's columns, and a query into its WHERE conditions.
 * Fields are {@code severity}, {@code service}, {@code status}, {@code name}, {@code kind}, {@code host},
 * {@code attr.<key>} and {@code resource.<key>}; a field the dataset does not map, or a masked attribute, is refused.
 */
final class TelemetryWhere {

    private final TelemetrySql sql;
    private final TelemetrySettings settings;
    private final String alias;

    TelemetryWhere(TelemetrySql sql, TelemetrySettings settings, String alias) {
        this.sql = sql;
        this.settings = settings;
        this.alias = alias == null ? "" : alias + ".";
    }

    /** A role's column, qualified by the alias. */
    String col(String role) {
        String column = settings.column(role);
        if (column == null) throw new IllegalArgumentException("This dataset has no column for '" + role + "'.");
        return alias + sql.col(column);
    }

    /** A role's column, or an empty text when the dataset has none. */
    String colOrEmpty(String role) {
        return settings.has(role) ? col(role) : sql.text("");
    }

    String mapJsonOrEmpty(String role) {
        return settings.has(role) ? alias + sql.mapJson(settings.column(role)) : sql.text("{}");
    }

    /** The span duration in milliseconds. */
    String duration() {
        return sql.durationMs(col("duration"), settings.durationUnit());
    }

    /** The expression of a filter field. */
    String field(String field) {
        if (field.startsWith("attr.") || field.startsWith("resource.")) {
            boolean attr = field.startsWith("attr.");
            String key = field.substring(attr ? 5 : 9);
            if (!TelemetrySettings.ATTRIBUTE.matcher(key).matches()) {
                throw new IllegalArgumentException("Not an attribute key: " + key);
            }
            if (settings.maskedAttributes().contains(key)) {
                throw new IllegalArgumentException("The attribute '" + key + "' is masked.");
            }
            String role = attr ? "attributes" : "resource";
            if (!settings.has(role)) throw new IllegalArgumentException("This dataset has no " + role + ".");
            return alias + sql.mapValue(settings.column(role), key);
        }
        if (field.equals("host")) {
            if (!settings.has("resource")) throw new IllegalArgumentException("This dataset has no resource.");
            return alias + sql.mapValue(settings.column("resource"), "host.name");
        }
        if (List.of("severity", "service", "status", "name", "kind").contains(field)) return col(field);
        throw new IllegalArgumentException("Unknown field '" + field + "'.");
    }

    /** The conditions of a query; {@code textRole} is the column free text searches (body or name). */
    List<String> conditions(TelemetryQuery q, String textRole) {
        List<String> out = new ArrayList<>();
        String time = col("time");
        out.add(time + " >= " + sql.time(q.from()));
        out.add(time + " < " + sql.time(q.to()));
        if (q.since() != null) out.add(time + " > " + sql.time(q.since()));
        if (q.text() != null) out.add(sql.contains(col(textRole), q.text()));
        if (q.traceId() != null) out.add(col("traceId") + " = " + sql.text(q.traceId()));
        if (q.minDurationMs() != null && settings.has("duration")) {
            out.add(duration() + " >= " + q.minDurationMs());
        }
        for (Map.Entry<String, List<String>> e : q.include().entrySet()) {
            if (!e.getValue().isEmpty()) out.add(field(e.getKey()) + " IN (" + values(e.getValue()) + ")");
        }
        for (Map.Entry<String, List<String>> e : q.exclude().entrySet()) {
            if (!e.getValue().isEmpty()) out.add("NOT (" + field(e.getKey()) + " IN (" + values(e.getValue()) + "))");
        }
        return out;
    }

    String where(TelemetryQuery q, String textRole) {
        return " WHERE " + String.join(" AND ", conditions(q, textRole));
    }

    private String values(List<String> values) {
        if (values.size() > 50) throw new IllegalArgumentException("At most 50 values per filter.");
        return values.stream().map(sql::text).collect(Collectors.joining(", "));
    }
}

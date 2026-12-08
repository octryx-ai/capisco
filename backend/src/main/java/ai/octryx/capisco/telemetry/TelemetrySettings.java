package ai.octryx.capisco.telemetry;

import ai.octryx.capisco.moduleapi.telemetry.TelemetryShape;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.*;
import java.util.regex.Pattern;

/**
 * How a dataset holds one telemetry shape: the column for each role, the unit of a span's duration and the attribute
 * keys masked before rows leave the server. Stored as JSON on the dataset; every name is checked when read and saved.
 */
public record TelemetrySettings(TelemetryShape shape, Map<String, String> columns, String durationUnit,
                                List<String> maskedAttributes) {

    /** A column name as a dataset field may have it. */
    public static final Pattern COLUMN = Pattern.compile("[A-Za-z_][A-Za-z0-9_]{0,99}");
    /** An attribute key: OpenTelemetry keys are dotted words. */
    public static final Pattern ATTRIBUTE = Pattern.compile("[A-Za-z0-9_][A-Za-z0-9_.:/-]{0,99}");
    public static final List<String> DURATION_UNITS = List.of("ns", "us", "ms", "s");
    private static final ObjectMapper JSON = new ObjectMapper();

    public TelemetrySettings {
        Objects.requireNonNull(shape, "shape");
        Map<String, String> checked = new LinkedHashMap<>();
        for (Map.Entry<String, String> e : (columns == null ? Map.<String, String>of() : columns).entrySet()) {
            if (shape.role(e.getKey()) == null) {
                throw new IllegalArgumentException("A " + shape.wireName() + " dataset has no role '" + e.getKey() + "'.");
            }
            String column = e.getValue() == null ? "" : e.getValue().trim();
            if (column.isEmpty()) continue;
            if (!COLUMN.matcher(column).matches()) {
                throw new IllegalArgumentException("Not a column name for '" + e.getKey() + "': " + column);
            }
            checked.put(e.getKey(), column);
        }
        for (TelemetryShape.Role r : shape.roles()) {
            if (r.required() && !checked.containsKey(r.key())) {
                throw new IllegalArgumentException("Name the column for '" + r.key() + "'.");
            }
        }
        columns = Collections.unmodifiableMap(checked);
        durationUnit = durationUnit == null || durationUnit.isBlank() ? "ns" : durationUnit.trim();
        if (!DURATION_UNITS.contains(durationUnit)) {
            throw new IllegalArgumentException("The duration unit is one of " + DURATION_UNITS + ".");
        }
        List<String> masked = new ArrayList<>();
        for (String key : maskedAttributes == null ? List.<String>of() : maskedAttributes) {
            String k = key == null ? "" : key.trim();
            if (k.isEmpty()) continue;
            if (!ATTRIBUTE.matcher(k).matches()) throw new IllegalArgumentException("Not an attribute key: " + k);
            if (!masked.contains(k)) masked.add(k);
        }
        maskedAttributes = List.copyOf(masked);
    }

    /** The OpenTelemetry (ClickStack) columns for the shape. */
    public static TelemetrySettings otel(TelemetryShape shape) {
        return new TelemetrySettings(shape, shape.otelColumns(), "ns", List.of());
    }

    /** The column of a role, or null when the dataset has none. */
    public String column(String role) {
        return columns.get(role);
    }

    public boolean has(String role) {
        return columns.containsKey(role);
    }

    public String toJson() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("shape", shape.wireName());
        out.put("columns", columns);
        out.put("durationUnit", durationUnit);
        out.put("maskedAttributes", maskedAttributes);
        try {
            return JSON.writeValueAsString(out);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    /** The stored settings, or empty when the dataset holds none. */
    @SuppressWarnings("unchecked")
    public static Optional<TelemetrySettings> fromJson(String text) {
        if (text == null || text.isBlank()) return Optional.empty();
        try {
            Map<String, Object> m = JSON.readValue(text, Map.class);
            return Optional.of(fromMap(m));
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("The telemetry settings are not JSON.");
        }
    }

    @SuppressWarnings("unchecked")
    public static TelemetrySettings fromMap(Map<String, Object> m) {
        Map<String, String> columns = new LinkedHashMap<>();
        if (m.get("columns") instanceof Map<?, ?> c) c.forEach((k, v) -> columns.put(String.valueOf(k), v == null ? null : String.valueOf(v)));
        List<String> masked = m.get("maskedAttributes") instanceof List<?> l ? l.stream().map(String::valueOf).toList() : List.of();
        return new TelemetrySettings(TelemetryShape.of(String.valueOf(m.get("shape"))), columns,
                m.get("durationUnit") == null ? null : String.valueOf(m.get("durationUnit")), masked);
    }

    public Map<String, Object> toMap() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("shape", shape.wireName());
        out.put("columns", columns);
        out.put("durationUnit", durationUnit);
        out.put("maskedAttributes", maskedAttributes);
        return out;
    }
}

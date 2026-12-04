package ai.octryx.capisco.datamanagement.dataset.semantics;

import java.util.Locale;

/** What a dataset field means for a chart: a time axis, a category, a number to aggregate, a flag. */
public enum FieldType {
    TIME, TEXT, NUMBER, BOOLEAN;

    public String wire() {
        return name().toLowerCase(Locale.ROOT);
    }

    /** The stored or sent name; null for null/blank, an exception for anything else unknown. */
    public static FieldType parse(String text) {
        if (text == null || text.isBlank()) {
            return null;
        }
        try {
            return valueOf(text.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Unknown field type '" + text + "' (time, text, number, boolean).");
        }
    }

    /**
     * From a database type name (JDBC name or the engine's own: DateTime64(3, 'UTC'), Nullable(Int64), timestamptz,
     * numeric(18,2), LowCardinality(String) ...). Unknown names are text - the type that allows the least.
     */
    public static FieldType infer(String dataType) {
        String t = dataType == null ? "" : dataType.toLowerCase(Locale.ROOT);
        if (t.contains("date") || t.contains("time")) {
            return TIME;
        }
        if (t.contains("bool") || t.equals("bit")) {
            return BOOLEAN;
        }
        if (t.matches(".*(int|dec|num|float|double|real|money|serial).*")) {
            return NUMBER;
        }
        return TEXT;
    }
}

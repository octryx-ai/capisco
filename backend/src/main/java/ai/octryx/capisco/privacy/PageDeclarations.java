package ai.octryx.capisco.privacy;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;

/**
 * What a page declares about its own result columns in {@code "privacy": {"fields": [{"column", "mask", "reason"}]}}: a
 * mask for an unclassified column, {@code NONE} for a computed non-personal column, or {@code BY_KEY} to mask key/value
 * rows by the source column each key names. Declarations apply to computed columns only, never unmask a direct
 * reference to a masked source column, and travel with the published version.
 */
public record PageDeclarations(Map<String, MaskType> masked, Set<String> notPersonal, Map<String, ByKey> byKey) {

    public static final String NONE = "NONE";
    public static final String BY_KEY = "BY_KEY";

    /** A value column masked row by row as the column its key column names. */
    public record ByKey(String keyColumn, String keyPrefix) {
    }

    public PageDeclarations(Map<String, MaskType> masked, Set<String> notPersonal) {
        this(masked, notPersonal, Map.of());
    }

    public static PageDeclarations none() {
        return new PageDeclarations(Map.of(), Set.of(), Map.of());
    }

    public static PageDeclarations of(JsonNode layout) {
        if (layout == null) {
            return none();
        }
        Map<String, MaskType> masked = new HashMap<>();
        java.util.Set<String> notPersonal = new java.util.HashSet<>();
        Map<String, ByKey> byKey = new HashMap<>();
        for (JsonNode f : layout.path("privacy").path("fields")) {
            String column = SqlLineage.normal(f.path("column").asText(""));
            String mask = f.path("mask").asText("").trim();
            if (column.isEmpty()) {
                continue;
            }
            if (mask.equalsIgnoreCase(NONE)) {
                notPersonal.add(column);
            } else if (mask.equalsIgnoreCase(BY_KEY) && !f.path("keyColumn").asText("").isBlank()) {
                byKey.put(column, new ByKey(SqlLineage.normal(f.path("keyColumn").asText()),
                        SqlLineage.normal(f.path("keyPrefix").asText(""))));
            } else {
                MaskType t = MaskType.parse(mask);
                masked.put(column, t != null ? t : MaskType.FULL);
            }
        }
        return new PageDeclarations(Map.copyOf(masked), Set.copyOf(notPersonal), Map.copyOf(byKey));
    }
}

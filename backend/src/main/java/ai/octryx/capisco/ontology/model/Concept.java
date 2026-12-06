package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;
import java.util.Locale;

/** One node of a taxonomy: a stable code, a preferred label, synonyms and the code of its broader concept. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record Concept(String code, String label, List<String> altLabels, String description, String parent) {

    public Concept {
        altLabels = altLabels == null ? List.of() : List.copyOf(altLabels);
    }

    /** True when a value names this concept by code, preferred label or a synonym, ignoring case and outer spaces. */
    public boolean names(String value) {
        if (value == null) return false;
        String v = normal(value);
        if (v.isEmpty()) return false;
        if (normal(code).equals(v) || normal(label).equals(v)) return true;
        return altLabels.stream().anyMatch(a -> normal(a).equals(v));
    }

    public Concept withAltLabels(List<String> next) {
        return new Concept(code, label, next, description, parent);
    }

    static String normal(String text) {
        return text == null ? "" : text.trim().toLowerCase(Locale.ROOT);
    }
}

package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * An is-a link: {@code subType} extends {@code superType} and inherits its properties, relations, time events and
 * actions. Reviewed like a relation; only accepted links shape the runtime's type hierarchy.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record Specialization(String key, String subType, String superType, SuggestionStatus status,
                             Provenance provenance) {

    public Specialization {
        if (status == null) status = SuggestionStatus.SUGGESTED;
    }

    public Specialization withDecision(SuggestionStatus decided, Provenance decidedProvenance) {
        return new Specialization(key, subType, superType, decided, decidedProvenance);
    }

    public Specialization withProvenance(Provenance next) {
        return withDecision(status, next);
    }

    public Specialization withKey(String next) {
        return new Specialization(next, subType, superType, status, provenance);
    }
}

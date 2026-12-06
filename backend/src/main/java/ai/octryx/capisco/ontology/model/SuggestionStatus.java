package ai.octryx.capisco.ontology.model;

/** Where a detected or hand-made element stands in the review: only accepted elements reach the runtime. */
public enum SuggestionStatus {
    SUGGESTED,
    ACCEPTED,
    REJECTED
}

package ai.octryx.capisco.ontology.model;

/** How many target objects one source object relates to; many-to-many needs a link dataset. */
public enum Cardinality {
    ONE_TO_ONE,
    MANY_TO_ONE,
    MANY_TO_MANY
}

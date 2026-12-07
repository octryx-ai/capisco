package ai.octryx.capisco.ontology.model;

/** Who may read or change a record field: everybody who sees the object, or only the workspace's builders. */
public enum FieldAudience {
    MEMBERS,
    BUILDERS
}

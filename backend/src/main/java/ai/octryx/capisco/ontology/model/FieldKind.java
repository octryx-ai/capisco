package ai.octryx.capisco.ontology.model;

/** What a record field holds; the kind decides how a value is checked, stored and shown. */
public enum FieldKind {
    TEXT,
    NUMBER,
    DATE,
    FLAG,
    CHOICE,
    OBJECT,
    USER
}

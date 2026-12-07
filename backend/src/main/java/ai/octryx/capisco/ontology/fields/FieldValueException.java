package ai.octryx.capisco.ontology.fields;

/** A value a record field refuses, with a sentence the editor can show next to the field. */
public class FieldValueException extends IllegalArgumentException {

    private final String field;

    public FieldValueException(String field, String message) {
        super(message);
        this.field = field;
    }

    public String field() {
        return field;
    }
}

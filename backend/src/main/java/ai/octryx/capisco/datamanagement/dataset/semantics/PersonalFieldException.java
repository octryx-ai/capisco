package ai.octryx.capisco.datamanagement.dataset.semantics;

/** A chart or metric uses a personal field other than by counting it. */
public class PersonalFieldException extends IllegalArgumentException {

    private final String field;

    public PersonalFieldException(DatasetSemantics.Field f, String what) {
        super(what + explain(f));
        this.field = f.name();
    }

    public String field() {
        return field;
    }

    private static String explain(DatasetSemantics.Field f) {
        return "suggested".equals(f.personalSource())
                ? " ('" + f.name() + "' has no privacy decision yet and its name looks like personal data - decide it"
                + " in the data management's privacy decisions; until then it is only counted)"
                : "";
    }
}

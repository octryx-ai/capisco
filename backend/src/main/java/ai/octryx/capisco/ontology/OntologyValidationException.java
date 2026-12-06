package ai.octryx.capisco.ontology;

import java.util.List;

/** A draft that cannot be published, with every reason at once. */
public class OntologyValidationException extends RuntimeException {

    private final List<String> problems;

    public OntologyValidationException(List<String> problems) {
        super(String.join("; ", problems));
        this.problems = List.copyOf(problems);
    }

    public List<String> problems() {
        return problems;
    }
}

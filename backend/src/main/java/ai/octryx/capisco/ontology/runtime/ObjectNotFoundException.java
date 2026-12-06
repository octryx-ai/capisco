package ai.octryx.capisco.ontology.runtime;

/** No such object, or none the caller may see; both answer the same so nothing leaks. */
public class ObjectNotFoundException extends RuntimeException {

    public ObjectNotFoundException(String message) {
        super(message);
    }
}

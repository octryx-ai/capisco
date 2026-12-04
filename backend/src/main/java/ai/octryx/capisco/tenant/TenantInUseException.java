package ai.octryx.capisco.tenant;

import java.util.Map;

/** The tenant is still referenced, so it was not deleted. */
public class TenantInUseException extends RuntimeException {

    private final transient Map<String, Integer> references;

    public TenantInUseException(Map<String, Integer> references) {
        super("tenant still referenced by " + references);
        this.references = Map.copyOf(references);
    }

    public Map<String, Integer> getReferences() {
        return references;
    }
}

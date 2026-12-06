package ai.octryx.capisco.ontology;

/**
 * Whose ontology a call means: a workspace by id and key, or Global ({@code workspaceId} null, key {@code _global}).
 * {@code ontologyId} is null until the first draft creates the ontology.
 */
public record OntologyScope(Long workspaceId, String key, String name, Long ontologyId) {

    public static final String GLOBAL_KEY = "_global";

    public boolean global() {
        return workspaceId == null;
    }

    public OntologyScope withOntology(Long id) {
        return new OntologyScope(workspaceId, key, name, id);
    }
}

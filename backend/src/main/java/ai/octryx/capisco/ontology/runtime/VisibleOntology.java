package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * The part of a published ontology the signed-in user may use: types whose dataset they may read (abstract types
 * with a visible subtype), relations whose datasets on both sides they may read, time events of visible types, the
 * taxonomies and the is-a links between visible types.
 */
public record VisibleOntology(String workspace, List<ObjectType> types, List<RelationType> relations,
                              List<TimeEvent> timeEvents, Map<String, DatasetRef> datasets, List<Taxonomy> taxonomies,
                              List<Specialization> specializations) {

    public VisibleOntology(String workspace, List<ObjectType> types, List<RelationType> relations,
                           List<TimeEvent> timeEvents, Map<String, DatasetRef> datasets) {
        this(workspace, types, relations, timeEvents, datasets, List.of(), List.of());
    }

    public Optional<ObjectType> type(String key) {
        return types.stream().filter(t -> t.key().equals(key)).findFirst();
    }

    public Optional<RelationType> relation(String key) {
        return relations.stream().filter(r -> r.key().equals(key)).findFirst();
    }

    public Optional<Taxonomy> taxonomy(String key) {
        return taxonomies.stream().filter(t -> t.key().equals(key)).findFirst();
    }

    public DatasetRef dataset(String datasetKey) {
        DatasetRef ref = datasets.get(datasetKey);
        if (ref == null) throw new IllegalStateException("Dataset '" + datasetKey + "' is not visible.");
        return ref;
    }

    public TypeHierarchy hierarchy() {
        return new TypeHierarchy(this);
    }
}

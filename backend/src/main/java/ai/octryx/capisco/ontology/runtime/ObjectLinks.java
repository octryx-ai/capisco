package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.ObjectType;
import ai.octryx.capisco.ontology.model.RelationType;
import ai.octryx.capisco.ontology.model.TimeEvent;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.LinkTarget;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Which columns of a dataset hold object keys: the key column of a type on the dataset, a relation's source column
 * that points at another type's key (on each subtype's dataset for an abstract source), and an event's object
 * column. A grid opting in links those cells to the object.
 */
@Service
public class ObjectLinks {

    private final OntologyRuntime runtime;

    public ObjectLinks(OntologyRuntime runtime) {
        this.runtime = runtime;
    }

    public Map<String, LinkTarget> forDataset(String workspace, Long datasetId) {
        return forDataset(runtime.visible(workspace), datasetId);
    }

    static Map<String, LinkTarget> forDataset(VisibleOntology ontology, Long datasetId) {
        Map<String, LinkTarget> links = new LinkedHashMap<>();
        if (datasetId == null) return links;
        for (ObjectType type : ontology.types()) {
            if (on(ontology, type.datasetKey(), datasetId)) links.put(type.keyColumn(), new LinkTarget(type.key(), type.page()));
        }
        for (RelationType relation : ontology.relations()) {
            ObjectType source = ontology.type(relation.sourceType()).orElse(null);
            ObjectType target = ontology.type(relation.targetType()).orElse(null);
            if (source == null || target == null || relation.manyToMany()) continue;
            boolean onSource = ontology.hierarchy().concrete(source.key()).stream().anyMatch(s -> on(ontology, s.datasetKey(), datasetId));
            if (onSource && relation.targetColumn().equalsIgnoreCase(target.keyColumn())) {
                links.putIfAbsent(relation.sourceColumn(), new LinkTarget(target.key(), target.page()));
            }
        }
        for (TimeEvent event : ontology.timeEvents()) {
            ObjectType owner = ontology.type(event.objectType()).orElse(null);
            if (owner != null && on(ontology, event.datasetKey(), datasetId)
                    && event.targetColumn().equalsIgnoreCase(owner.keyColumn())) {
                links.putIfAbsent(event.objectColumn(), new LinkTarget(owner.key(), owner.page()));
            }
        }
        return links;
    }

    private static boolean on(VisibleOntology ontology, String datasetKey, Long datasetId) {
        DatasetRef ref = datasetKey == null ? null : ontology.datasets().get(datasetKey);
        return ref != null && datasetId.equals(ref.id());
    }
}

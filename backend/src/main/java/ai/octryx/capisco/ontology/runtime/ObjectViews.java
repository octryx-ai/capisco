package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * The generic object page: one object under its most specific type, with inherited properties, its concepts, related
 * objects per relation, its timeline and the actions of its type.
 */
@Service
public class ObjectViews {

    static final int RELATED_LIMIT = 10;
    static final int MAX_RELATED = 100;
    static final int TIMELINE_LIMIT = 50;
    private static final Logger log = LoggerFactory.getLogger(ObjectViews.class);

    private final OntologyRuntime runtime;
    private final ObjectRows rows;

    public ObjectViews(OntologyRuntime runtime, ObjectRows rows) {
        this.runtime = runtime;
        this.rows = rows;
    }

    public ObjectView view(String workspace, String typeKey, String id) {
        return view(runtime.visible(workspace), typeKey, id);
    }

    public RelatedObjects related(String workspace, String typeKey, String id, String relationKey, String direction,
                                  int limit) {
        VisibleOntology ontology = runtime.visible(workspace);
        TypeHierarchy hierarchy = ontology.hierarchy();
        RelationType relation = ontology.relation(relationKey)
                .orElseThrow(() -> new ObjectNotFoundException("No relation " + relationKey));
        ObjectRowLoader.Loaded loaded = new ObjectRowLoader(ontology, hierarchy, rows).load(typeKey, id);
        boolean forward = !"backward".equals(direction);
        if (!hierarchy.chainKeys(loaded.type().key()).contains(forward ? relation.sourceType() : relation.targetType())) {
            throw new ObjectNotFoundException("The relation does not start at this type.");
        }
        return new RelatedObjectsReader(ontology, hierarchy, rows).read(relation, forward, loaded.row(),
                Math.max(1, Math.min(MAX_RELATED, limit)));
    }

    ObjectView view(VisibleOntology ontology, String typeKey, String id) {
        TypeHierarchy hierarchy = ontology.hierarchy();
        ObjectRowLoader.Loaded loaded = new ObjectRowLoader(ontology, hierarchy, rows).load(typeKey, id);
        ObjectType type = loaded.type();
        Map<String, Object> row = loaded.row();
        Set<String> shownAsRelation = referenceColumns(ontology, hierarchy, type);
        List<PropertyValue> properties = hierarchy.properties(type.key()).stream().map(TypeHierarchy.Inherited::property)
                .filter(ObjectProperty::visible).filter(p -> !shownAsRelation.contains(p.column().toLowerCase(java.util.Locale.ROOT)))
                .map(p -> KeyProperties.value(ontology, p, row.get(p.column()))).toList();
        List<ConceptPath> concepts = properties.stream().map(PropertyValue::concept).filter(Objects::nonNull).toList();
        RelatedObjectsReader reader = new RelatedObjectsReader(ontology, hierarchy, rows);
        Set<String> chain = hierarchy.chainKeys(type.key());
        List<RelatedObjects> related = new ArrayList<>();
        for (RelationType relation : hierarchy.relations(type.key())) {
            if (chain.contains(relation.sourceType())) related.add(reader.read(relation, true, row, RELATED_LIMIT));
            if (chain.contains(relation.targetType())) related.add(reader.read(relation, false, row, RELATED_LIMIT));
        }
        String title = reader.titles().titles(type, List.of(row), null).get(0);
        List<TypeInfo> lineage = hierarchy.chain(type.key()).stream().map(t -> TypeInfo.of(t, hierarchy)).toList();
        List<ActionInfo> actions = hierarchy.actions(type.key()).stream()
                .map(a -> new ActionInfo(a.key(), a.label(), a.icon())).toList();
        return new ObjectView(TypeInfo.of(type, hierarchy), lineage, ObjectViewModel.text(row.get(type.keyColumn())), title,
                properties, concepts, related, timeline(ontology, hierarchy, type, row), actions);
    }

    /** Columns that hold another object's key: the page shows that object by title in its relation, not the key. */
    private static Set<String> referenceColumns(VisibleOntology ontology, TypeHierarchy hierarchy, ObjectType type) {
        Set<String> chain = hierarchy.chainKeys(type.key());
        Set<String> out = new java.util.HashSet<>();
        hierarchy.relations(type.key()).stream().filter(r -> !r.manyToMany() && chain.contains(r.sourceType()))
                .filter(r -> !r.sourceColumn().equalsIgnoreCase(type.keyColumn()))
                .forEach(r -> out.add(r.sourceColumn().toLowerCase(java.util.Locale.ROOT)));
        return out;
    }

    private List<TimelineEntry> timeline(VisibleOntology ontology, TypeHierarchy hierarchy, ObjectType type,
                                         Map<String, Object> row) {
        List<TimelineEntry> entries = new ArrayList<>();
        for (TimeEvent event : hierarchy.timeEvents(type.key())) {
            Object value = row.get(event.targetColumn());
            if (value == null) continue;
            DatasetRef dataset = ontology.dataset(event.datasetKey());
            List<String> columns = event.titleColumn() == null ? List.of(event.timeColumn())
                    : List.of(event.timeColumn(), event.titleColumn());
            try {
                for (Map<String, Object> m : rows.read(dataset.id(), ObjectSql.timeline(dataset, columns,
                        event.objectColumn(), event.timeColumn(), value), TIMELINE_LIMIT)) {
                    entries.add(new TimelineEntry(event.key(), event.name(), m.get(event.timeColumn()),
                            event.titleColumn() == null ? null : m.get(event.titleColumn())));
                }
            } catch (RuntimeException unavailable) {
                log.debug("Time event {} unavailable: {}", event.key(), unavailable.getMessage());
            }
        }
        entries.sort(Comparator.comparing((TimelineEntry e) -> String.valueOf(e.time())).reversed());
        return entries.size() > TIMELINE_LIMIT ? entries.subList(0, TIMELINE_LIMIT) : entries;
    }
}

package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;

import java.util.*;

/**
 * Loads one object's row under its most specific type. An abstract type tries its concrete subtypes; a concrete type
 * looks whether a subtype sharing its key has the object; inherited columns come from the concrete ancestor's row.
 */
final class ObjectRowLoader {

    record Loaded(ObjectType type, Map<String, Object> row) { }

    private final VisibleOntology ontology;
    private final TypeHierarchy hierarchy;
    private final ObjectRows rows;

    ObjectRowLoader(VisibleOntology ontology, TypeHierarchy hierarchy, ObjectRows rows) {
        this.ontology = ontology;
        this.hierarchy = hierarchy;
        this.rows = rows;
    }

    Loaded load(String typeKey, String id) {
        ObjectType requested = ontology.type(typeKey).orElseThrow(() -> new ObjectNotFoundException("No object type " + typeKey));
        List<ObjectType> candidates = requested.abstractType() ? hierarchy.concrete(typeKey) : List.of(requested);
        for (ObjectType candidate : candidates) {
            Map<String, Object> row = own(candidate, id);
            if (row == null) continue;
            ObjectType specific = candidate;
            for (ObjectType sub : hierarchy.specializations(candidate.key())) {
                Map<String, Object> subRow = own(sub, id);
                if (subRow != null) {
                    specific = sub;
                    row = merged(row, subRow);
                    break;
                }
            }
            Optional<ObjectType> ancestor = hierarchy.concreteAncestor(specific.key());
            if (ancestor.isPresent() && !ancestor.get().key().equals(candidate.key())) {
                Map<String, Object> above = own(ancestor.get(), id);
                if (above != null) row = merged(above, row);
            }
            return new Loaded(specific, row);
        }
        throw new ObjectNotFoundException("No " + requested.name() + " " + id);
    }

    /** The type's own row, or null; the dataset's rules decide whether it is there at all. */
    private Map<String, Object> own(ObjectType type, String id) {
        DatasetRef dataset = ontology.dataset(type.datasetKey());
        List<Map<String, Object>> found = rows.read(dataset.id(), ObjectSql.byKey(dataset, columns(type, dataset),
                type.keyColumn(), id), 1);
        return found.isEmpty() ? null : found.get(0);
    }

    /** Columns the type declares itself, plus inherited ones its dataset is known to have. */
    Set<String> columns(ObjectType type, DatasetRef dataset) {
        Set<String> own = new LinkedHashSet<>(List.of(type.keyColumn()));
        if (!type.titledByKey()) own.add(type.titleColumn());
        type.properties().forEach(p -> own.add(p.column()));
        for (RelationType r : ontology.relations()) {
            if (r.sourceType().equals(type.key())) own.add(r.sourceColumn());
            if (r.targetType().equals(type.key())) own.add(r.targetColumn());
        }
        ontology.timeEvents().stream().filter(e -> e.objectType().equals(type.key())).forEach(e -> own.add(e.targetColumn()));
        Set<String> inherited = new LinkedHashSet<>();
        for (ObjectType ancestor : hierarchy.chain(type.key())) {
            if (ancestor == type) continue;
            boolean shared = ancestor.abstractType();
            List<String> wanted = new ArrayList<>(List.of(ancestor.titleColumn()));
            ancestor.properties().forEach(p -> wanted.add(p.column()));
            hierarchy.relations(ancestor.key()).forEach(r -> wanted.add(ancestor.key().equals(r.sourceType()) ? r.sourceColumn() : r.targetColumn()));
            ontology.timeEvents().stream().filter(e -> e.objectType().equals(ancestor.key())).forEach(e -> wanted.add(e.targetColumn()));
            for (String c : wanted) {
                if (c != null && (shared || (!dataset.columnTypes().isEmpty() && dataset.knowsColumn(c)))) inherited.add(c);
            }
        }
        own.addAll(inherited);
        return own;
    }

    private static Map<String, Object> merged(Map<String, Object> base, Map<String, Object> over) {
        Map<String, Object> out = new LinkedHashMap<>(base);
        over.forEach((k, v) -> { if (v != null || !out.containsKey(k)) out.put(k, v); });
        return out;
    }
}

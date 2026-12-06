package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.*;

import java.util.*;

/**
 * The few properties that tell objects of a type apart in a compact list (status, time, amount, country, text) and
 * the concept a classified value names.
 */
final class KeyProperties {

    static final int MAX = 3;
    private static final List<PropertyKind> ORDER = List.of(PropertyKind.STATUS, PropertyKind.TIME, PropertyKind.AMOUNT,
            PropertyKind.COUNTRY, PropertyKind.TEXT);

    private KeyProperties() {
    }

    /** Visible properties of the type's own dataset, by kind, leaving out the key and the title. */
    static List<ObjectProperty> of(TypeHierarchy hierarchy, ObjectType type, DatasetRef dataset) {
        String title = hierarchy.titleColumn(type.key()).orElse(type.keyColumn());
        return hierarchy.properties(type.key()).stream().map(TypeHierarchy.Inherited::property)
                .filter(p -> p.visible() && p.kind() != PropertyKind.KEY && ORDER.contains(p.kind()))
                .filter(p -> !p.column().equalsIgnoreCase(type.keyColumn()) && !p.column().equalsIgnoreCase(title))
                .filter(p -> dataset.knowsColumn(p.column()))
                .sorted(Comparator.comparingInt(p -> ORDER.indexOf(p.kind()))).limit(MAX).toList();
    }

    static List<Column> columns(List<ObjectProperty> properties) {
        return properties.stream().map(p -> new Column(p.column(), p.label(), p.kind())).toList();
    }

    static List<PropertyValue> values(VisibleOntology ontology, List<ObjectProperty> properties, Map<String, Object> row) {
        return properties.stream().map(p -> value(ontology, p, row.get(p.column()))).toList();
    }

    static PropertyValue value(VisibleOntology ontology, ObjectProperty p, Object value) {
        return new PropertyValue(p.column(), p.label(), p.kind(), value, concept(ontology, p, value));
    }

    /** The concept a classified value names, with its broader concepts; null when unbound or unmapped. */
    static ConceptPath concept(VisibleOntology ontology, ObjectProperty p, Object value) {
        if (p.taxonomy() == null || value == null) return null;
        Optional<Taxonomy> taxonomy = ontology.taxonomy(p.taxonomy());
        Optional<Concept> concept = taxonomy.flatMap(t -> t.conceptFor(value));
        if (concept.isEmpty()) return null;
        List<ConceptStep> path = taxonomy.get().path(concept.get().code()).stream()
                .map(c -> new ConceptStep(c.code(), c.label())).toList();
        return new ConceptPath(taxonomy.get().key(), taxonomy.get().name(), p.label(), path);
    }
}

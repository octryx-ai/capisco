package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.*;

/** Related objects along one relation, as a compact table: titles, a few key properties and the total count. */
final class RelatedObjectsReader {

    private static final Logger log = LoggerFactory.getLogger(RelatedObjectsReader.class);

    private final VisibleOntology ontology;
    private final TypeHierarchy hierarchy;
    private final ObjectRows rows;
    private final ObjectTitles titles;

    RelatedObjectsReader(VisibleOntology ontology, TypeHierarchy hierarchy, ObjectRows rows) {
        this.ontology = ontology;
        this.hierarchy = hierarchy;
        this.rows = rows;
        this.titles = new ObjectTitles(ontology, hierarchy, rows);
    }

    ObjectTitles titles() {
        return titles;
    }

    RelatedObjects read(RelationType relation, boolean forward, Map<String, Object> row, int limit) {
        ObjectType other = ontology.type(forward ? relation.targetType() : relation.sourceType()).orElseThrow();
        String name = forward ? relation.forwardName() : relation.backwardName();
        String direction = forward ? "forward" : "backward";
        TypeInfo info = TypeInfo.of(other, hierarchy);
        try {
            DatasetRef dataset = ontology.dataset(other.datasetKey());
            List<ObjectProperty> keyProperties = KeyProperties.of(hierarchy, other, dataset);
            List<Column> columns = KeyProperties.columns(keyProperties);
            Object value = row.get(forward ? relation.sourceColumn() : relation.targetColumn());
            if (value == null) return new RelatedObjects(relation.key(), name, direction, info, List.of(), false, false, 0, columns);
            List<Object> values = List.of(value);
            long linked = -1;
            if (relation.manyToMany()) {
                DatasetRef link = ontology.dataset(relation.linkDatasetKey());
                String own = forward ? relation.linkSourceColumn() : relation.linkTargetColumn();
                String far = forward ? relation.linkTargetColumn() : relation.linkSourceColumn();
                values = rows.read(link.id(), ObjectSql.whereIn(link, List.of(far), own, values), limit + 1).stream()
                        .map(m -> m.get(far)).filter(Objects::nonNull).distinct().toList();
                linked = values.size() > limit ? count(link, own, List.of(value)) : values.size();
            }
            if (values.isEmpty()) return new RelatedObjects(relation.key(), name, direction, info, List.of(), false, false, 0, columns);
            String match = forward ? relation.targetColumn() : relation.sourceColumn();
            Set<String> wanted = new LinkedHashSet<>(List.of(other.keyColumn()));
            wanted.addAll(titles.columns(other, relation.key()));
            keyProperties.forEach(p -> wanted.add(p.column()));
            List<Map<String, Object>> found = rows.read(dataset.id(), ObjectSql.whereIn(dataset, wanted, match, values), limit + 1);
            List<Map<String, Object>> shown = found.subList(0, Math.min(limit, found.size()));
            List<String> names = titles.titles(other, shown, relation.key());
            List<ObjectRef> items = new ArrayList<>();
            for (int i = 0; i < shown.size(); i++) {
                Map<String, Object> m = shown.get(i);
                items.add(new ObjectRef(other.key(), ObjectViewModel.text(m.get(other.keyColumn())), names.get(i),
                        KeyProperties.values(ontology, keyProperties, m)));
            }
            boolean more = found.size() > limit || (relation.manyToMany() && linked > limit);
            long total = relation.manyToMany() ? linked : found.size() > limit ? count(dataset, match, values) : found.size();
            return new RelatedObjects(relation.key(), name, direction, info, items, more, false, total, columns);
        } catch (RuntimeException unavailable) {
            // A relation whose dataset refuses the read shows as unavailable; the object itself stays readable.
            log.debug("Relation {} unavailable: {}", relation.key(), unavailable.getMessage());
            return new RelatedObjects(relation.key(), name, direction, info, List.of(), false, true, 0, List.of());
        }
    }

    private long count(DatasetRef dataset, String column, List<Object> values) {
        List<Map<String, Object>> found = rows.read(dataset.id(), ObjectSql.count(dataset, column, values), 1);
        Object n = found.isEmpty() ? null : found.get(0).values().iterator().next();
        return n instanceof Number number ? number.longValue() : 0;
    }
}

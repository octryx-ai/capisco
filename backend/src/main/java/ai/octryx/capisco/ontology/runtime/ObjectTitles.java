package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.*;

/**
 * Names objects for people. A type with a title column uses it; a type titled only by its key is named after the
 * objects it points at (an order line after its product), so lists never show a bare key when something names it.
 */
final class ObjectTitles {

    static final int MAX_NAMING_RELATIONS = 2;
    private static final Logger log = LoggerFactory.getLogger(ObjectTitles.class);

    private final VisibleOntology ontology;
    private final TypeHierarchy hierarchy;
    private final ObjectRows rows;

    ObjectTitles(VisibleOntology ontology, TypeHierarchy hierarchy, ObjectRows rows) {
        this.ontology = ontology;
        this.hierarchy = hierarchy;
        this.rows = rows;
    }

    /** The n:1 relations that name objects of a titled-by-key type, leaving out the one a list came along. */
    List<RelationType> namingRelations(ObjectType type, String except) {
        if (hierarchy.titleColumn(type.key()).isPresent()) return List.of();
        Set<String> chain = hierarchy.chainKeys(type.key());
        return ontology.relations().stream()
                .filter(r -> chain.contains(r.sourceType()) && !r.manyToMany() && !r.key().equals(except))
                .filter(r -> ontology.type(r.targetType()).map(t -> !t.titledByKey()).orElse(false))
                .limit(MAX_NAMING_RELATIONS).toList();
    }

    /** The columns a row needs so {@link #titles} can name it. */
    Set<String> columns(ObjectType type, String except) {
        Set<String> out = new LinkedHashSet<>();
        hierarchy.titleColumn(type.key()).ifPresent(out::add);
        namingRelations(type, except).forEach(r -> out.add(r.sourceColumn()));
        return out;
    }

    /** One title per row, in row order. */
    List<String> titles(ObjectType type, List<Map<String, Object>> found, String except) {
        Optional<String> own = hierarchy.titleColumn(type.key());
        if (own.isPresent()) {
            return found.stream().map(r -> r.get(own.get()) == null ? fallback(type, r) : String.valueOf(r.get(own.get()))).toList();
        }
        List<RelationType> naming = namingRelations(type, except);
        List<Map<Object, String>> names = naming.stream().map(r -> targetTitles(r, found)).toList();
        List<String> out = new ArrayList<>();
        for (Map<String, Object> row : found) {
            List<String> parts = new ArrayList<>();
            for (int i = 0; i < naming.size(); i++) {
                String name = names.get(i).get(key(row.get(naming.get(i).sourceColumn())));
                if (name != null) parts.add(name);
            }
            out.add(parts.isEmpty() ? fallback(type, row) : String.join(" · ", parts));
        }
        return out;
    }

    /** Titles of the objects the relation points at; an abstract target is looked up in each concrete subtype. */
    private Map<Object, String> targetTitles(RelationType relation, List<Map<String, Object>> found) {
        List<Object> values = found.stream().map(r -> r.get(relation.sourceColumn())).filter(Objects::nonNull).distinct().toList();
        Map<Object, String> out = new HashMap<>();
        if (values.isEmpty()) return out;
        for (ObjectType target : hierarchy.concrete(relation.targetType())) {
            Optional<String> title = hierarchy.titleColumn(target.key());
            if (title.isEmpty()) continue;
            try {
                DatasetRef dataset = ontology.dataset(target.datasetKey());
                for (Map<String, Object> m : rows.read(dataset.id(), ObjectSql.whereIn(dataset,
                        List.of(relation.targetColumn(), title.get()), relation.targetColumn(), values), values.size())) {
                    if (m.get(title.get()) != null) out.putIfAbsent(key(m.get(relation.targetColumn())), String.valueOf(m.get(title.get())));
                }
            } catch (RuntimeException unavailable) {
                log.debug("Titles through {} unavailable: {}", relation.key(), unavailable.getMessage());
            }
        }
        return out;
    }

    private static String fallback(ObjectType type, Map<String, Object> row) {
        return type.name() + " " + ObjectViewModel.text(row.get(type.keyColumn()));
    }

    /** Keys compare as text, so a number from one dataset finds the same number from another. */
    private static Object key(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}

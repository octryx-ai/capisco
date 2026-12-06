package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;

/**
 * What taxonomies, classifications and the type hierarchy need before publishing: unique keys and codes, accepted
 * taxonomies behind every bound property, one parent per type, no is-a cycle, and abstract types whose subtypes all
 * carry the shared columns.
 */
final class TaxonomyValidation {

    private TaxonomyValidation() {
    }

    static List<String> problems(OntologyModel accepted, Function<String, Optional<DatasetRef>> datasets) {
        List<String> problems = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        for (Taxonomy taxonomy : accepted.taxonomies()) {
            String where = "Taxonomy '" + taxonomy.key() + "'";
            if (!OntologyNames.isKey(taxonomy.key()) || !keys.add(taxonomy.key())) problems.add(where + ": invalid or duplicate key");
            if (taxonomy.concepts().isEmpty()) problems.add(where + ": no concepts");
            Set<String> codes = new HashSet<>();
            taxonomy.concepts().forEach(c -> { if (!codes.add(c.code())) problems.add(where + ": duplicate code '" + c.code() + "'"); });
        }
        for (ObjectType type : accepted.objectTypes()) {
            for (ObjectProperty p : type.properties()) {
                if (p.taxonomy() != null && accepted.taxonomy(p.taxonomy()).isEmpty()) {
                    problems.add("Object type '" + type.key() + "': property '" + p.column() + "' is bound to taxonomy '"
                            + p.taxonomy() + "', which is not accepted");
                }
            }
        }
        Map<String, String> parent = new HashMap<>();
        for (Specialization link : accepted.specializations()) {
            String where = "Is-a '" + link.key() + "'";
            Optional<ObjectType> sub = accepted.type(link.subType());
            Optional<ObjectType> sup = accepted.type(link.superType());
            if (sub.isEmpty() || sup.isEmpty()) {
                problems.add(where + ": both object types have to be accepted");
                continue;
            }
            if (parent.putIfAbsent(link.subType(), link.superType()) != null) {
                problems.add(where + ": type '" + link.subType() + "' already extends '" + parent.get(link.subType()) + "'");
            }
            if (sup.get().abstractType() && !sub.get().abstractType()) sharedColumns(problems, where, sup.get(), sub.get(), datasets);
        }
        for (String type : parent.keySet()) {
            Set<String> seen = new HashSet<>();
            for (String next = type; next != null; next = parent.get(next)) {
                if (!seen.add(next)) {
                    problems.add("Object type '" + type + "': its is-a chain comes back to itself");
                    break;
                }
            }
        }
        for (ObjectType type : accepted.objectTypes()) {
            if (type.abstractType() && !parent.containsValue(type.key())) {
                problems.add("Object type '" + type.key() + "': an abstract type needs at least one accepted subtype");
            }
        }
        return problems;
    }

    private static void sharedColumns(List<String> problems, String where, ObjectType sup, ObjectType sub,
                                      Function<String, Optional<DatasetRef>> datasets) {
        Optional<DatasetRef> dataset = datasets.apply(sub.datasetKey());
        if (dataset.isEmpty()) return;
        OntologyValidation.column(problems, where, "inherited key column", sup.keyColumn(), dataset.get(), true);
        OntologyValidation.column(problems, where, "inherited title column", sup.titleColumn(), dataset.get(), true);
        sup.properties().forEach(p -> OntologyValidation.column(problems, where, "inherited property", p.column(),
                dataset.get(), false));
    }
}

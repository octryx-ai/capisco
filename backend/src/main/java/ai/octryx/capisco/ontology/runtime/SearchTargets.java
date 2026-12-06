package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;

import java.util.*;

/**
 * Which datasets a search over a type reads: its own, by its title or an abstract ancestor's, or for a subtype titled by
 * its key the concrete ancestor that names it, keeping only the subtype's keys. Without a type, subtypes whose rows sit
 * in their ancestor's table are not searched twice.
 */
final class SearchTargets {

    /** A type to search: rows come from {@code source}, and when {@code narrowTo} is set only its keys count. */
    record Target(ObjectType type, ObjectType source, String titleColumn, ObjectType narrowTo) { }

    /** A concept filter: objects classified under {@code code} of {@code taxonomy} or below it. */
    record ConceptFilter(String taxonomy, String code) {
        static List<ConceptFilter> parse(List<String> raw) {
            List<ConceptFilter> out = new ArrayList<>();
            if (raw == null) return out;
            for (String r : raw) {
                int cut = r == null ? -1 : r.indexOf(':');
                if (cut > 0 && cut < r.length() - 1) out.add(new ConceptFilter(r.substring(0, cut), r.substring(cut + 1)));
            }
            return out;
        }
    }

    private SearchTargets() {
    }

    static List<Target> of(VisibleOntology ontology, TypeHierarchy hierarchy, String typeFilter) {
        List<ObjectType> types = typeFilter == null || typeFilter.isBlank()
                ? ontology.types().stream().filter(t -> !t.abstractType() && hierarchy.concreteAncestor(t.key()).isEmpty()).toList()
                : hierarchy.concrete(typeFilter);
        List<Target> out = new ArrayList<>();
        for (ObjectType type : types) {
            Optional<ObjectType> titled = hierarchy.chain(type.key()).stream().filter(t -> !t.titledByKey()).findFirst();
            if (titled.isEmpty() || titled.get() == type || titled.get().abstractType()) {
                out.add(new Target(type, type, titled.map(ObjectType::titleColumn).orElse(type.titleColumn()), null));
            } else {
                out.add(new Target(type, titled.get(), titled.get().titleColumn(), type));
            }
        }
        return out;
    }

    /** The source dataset's columns bound to a taxonomy, through the type's own or inherited properties. */
    static List<String> boundColumns(TypeHierarchy hierarchy, Target target, DatasetRef dataset, String taxonomy) {
        List<String> out = new ArrayList<>();
        for (TypeHierarchy.Inherited p : hierarchy.properties(target.type().key())) {
            if (!taxonomy.equals(p.property().taxonomy())) continue;
            boolean declared = target.source().hasColumn(p.property().column());
            if (declared || (!dataset.columnTypes().isEmpty() && dataset.knowsColumn(p.property().column()))) {
                out.add(p.property().column());
            }
        }
        return out;
    }

    /** The values that name a concept or any concept below it: codes, labels and synonyms. */
    static List<Object> values(Taxonomy taxonomy, String code) {
        Set<Object> out = new LinkedHashSet<>();
        for (String c : taxonomy.subtree(code)) {
            taxonomy.concept(c).ifPresent(concept -> {
                out.add(concept.code());
                out.add(concept.label());
                out.addAll(concept.altLabels());
            });
        }
        return new ArrayList<>(out);
    }

    /** SQL filters for the concept filters on a target, or null when the target cannot be classified by one of them. */
    static List<ObjectSql.Filter> filters(VisibleOntology ontology, TypeHierarchy hierarchy, Target target,
                                          DatasetRef dataset, List<ConceptFilter> concepts) {
        List<ObjectSql.Filter> out = new ArrayList<>();
        for (ConceptFilter f : concepts) {
            Optional<Taxonomy> taxonomy = ontology.taxonomy(f.taxonomy());
            List<String> columns = boundColumns(hierarchy, target, dataset, f.taxonomy());
            if (taxonomy.isEmpty() || columns.isEmpty()) return null;
            out.add(new ObjectSql.Filter(columns.get(0), values(taxonomy.get(), f.code())));
        }
        return out;
    }
}

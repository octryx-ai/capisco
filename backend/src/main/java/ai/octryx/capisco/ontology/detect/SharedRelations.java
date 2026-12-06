package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.OntologyNames;
import ai.octryx.capisco.ontology.model.*;

import java.util.*;

/**
 * A relation every subtype of a detected abstract type has the same way (same column, same target) becomes one
 * relation of the abstract type, which the subtypes inherit; the per-subtype copies are dropped.
 */
final class SharedRelations {

    private SharedRelations() {
    }

    static List<RelationType> lift(List<RelationType> relations, List<ObjectType> abstracts, List<Specialization> links,
                                   Set<String> relationKeys) {
        List<RelationType> out = new ArrayList<>(relations);
        for (ObjectType parent : abstracts) {
            Set<String> subtypes = new LinkedHashSet<>();
            links.stream().filter(l -> l.superType().equals(parent.key())).forEach(l -> subtypes.add(l.subType()));
            if (subtypes.size() < 2) continue;
            Map<String, List<RelationType>> byEnd = new LinkedHashMap<>();
            for (RelationType r : out) {
                if (!subtypes.contains(r.sourceType()) || r.manyToMany() || !parent.hasColumn(r.sourceColumn())) continue;
                String end = (r.sourceColumn() + "|" + r.targetType() + "|" + r.targetColumn() + "|" + r.cardinality())
                        .toLowerCase(Locale.ROOT);
                byEnd.computeIfAbsent(end, k -> new ArrayList<>()).add(r);
            }
            for (List<RelationType> same : byEnd.values()) {
                Set<String> covered = new HashSet<>();
                same.forEach(r -> covered.add(r.sourceType()));
                if (!covered.equals(subtypes)) continue;
                RelationType first = same.get(0);
                String noun = Optional.ofNullable(NamePatterns.referencedNoun(first.sourceColumn())).orElse(first.targetType());
                same.forEach(r -> relationKeys.remove(r.key()));
                out.removeAll(same);
                out.add(new RelationType(free(parent.key() + "_" + OntologyNames.slug(noun), relationKeys), parent.key(),
                        first.targetType(), first.sourceColumn(), first.targetColumn(), first.cardinality(), null, null,
                        null, null, first.forwardName(), parent.plural(), SuggestionStatus.SUGGESTED, lowest(same)));
            }
        }
        return out;
    }

    /** The weakest evidence of the copies, with the shared-columns signal added. */
    private static Provenance lowest(List<RelationType> same) {
        Provenance weakest = same.stream().map(RelationType::provenance).filter(Objects::nonNull)
                .min(Comparator.comparingDouble(Provenance::score)).orElse(new Provenance(List.of(), 0.5, null, null, null));
        List<String> signals = new ArrayList<>(weakest.signals());
        if (!signals.contains("shared-columns")) signals.add("shared-columns");
        return new Provenance(signals, weakest.score(), weakest.matchRate(), null, null);
    }

    private static String free(String base, Set<String> taken) {
        String key = base;
        for (int n = 2; !taken.add(key); n++) key = base + "_" + n;
        return key;
    }
}

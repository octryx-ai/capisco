package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.model.*;

import java.util.*;
import java.util.function.Function;
import java.util.function.UnaryOperator;

/**
 * The taxonomy and is-a part of laying a fresh detection over the draft, with the same rules as for types: decided
 * elements keep their decision and get fresh signals, open suggestions are replaced, new ones are added.
 */
final class TaxonomyMerge {

    record Taxonomies(List<Taxonomy> list, Map<String, String> keys, int added) { }

    private TaxonomyMerge() {
    }

    static Taxonomies taxonomies(List<Taxonomy> existing, List<Taxonomy> detected, String dataSourceName) {
        Map<String, Taxonomy> fresh = new LinkedHashMap<>();
        detected.forEach(t -> fresh.put(id(t), t));
        Set<String> taken = new HashSet<>();
        existing.forEach(t -> taken.add(t.key()));
        Map<String, String> keys = new HashMap<>();
        List<Taxonomy> out = new ArrayList<>();
        for (Taxonomy t : existing) {
            boolean ours = t.source() != null && dataSourceName.equals(t.source().dataSourceName());
            Taxonomy found = ours ? fresh.remove(id(t)) : null;
            if (found != null) keys.put(found.key(), t.key());
            if (!ours) out.add(t);
            else if (t.status() == SuggestionStatus.SUGGESTED) {
                if (found != null) out.add(found.withKey(t.key()));
            } else if (t.provenance() != null) {
                out.add(t.withProvenance(found == null ? DetectionMerge.missing(t.provenance())
                        : t.provenance().refreshedFrom(found.provenance())));
            } else out.add(t);
        }
        int added = 0;
        for (Taxonomy t : fresh.values()) {
            String key = DetectionMerge.free(t.key(), taken);
            keys.put(t.key(), key);
            out.add(t.withKey(key));
            added++;
        }
        return new Taxonomies(out, keys, added);
    }

    /** A fresh type's bindings, pointing at the merged taxonomy keys. */
    static ObjectType rebind(ObjectType type, Map<String, String> keys) {
        return type.withProperties(type.properties().stream().map(p -> p.taxonomy() == null ? p
                : new ObjectProperty(p.column(), p.label(), p.kind(), p.visible(), p.dataType(),
                        keys.getOrDefault(p.taxonomy(), p.taxonomy()))).toList());
    }

    /** Is-a links by their two types after the type keys were merged; links of rejected types are dropped. */
    static List<Specialization> specializations(List<Specialization> existing, List<Specialization> detected,
                                                UnaryOperator<String> typeKey, Set<String> rejected,
                                                Function<String, Boolean> ours) {
        Map<String, Specialization> fresh = new LinkedHashMap<>();
        for (Specialization s : detected) {
            Specialization mapped = new Specialization(s.key(), typeKey.apply(s.subType()), typeKey.apply(s.superType()),
                    s.status(), s.provenance());
            if (!rejected.contains(mapped.subType()) && !rejected.contains(mapped.superType())) fresh.put(pair(mapped), mapped);
        }
        Set<String> taken = new HashSet<>();
        existing.forEach(s -> taken.add(s.key()));
        List<Specialization> out = new ArrayList<>();
        for (Specialization s : existing) {
            Specialization found = fresh.remove(pair(s));
            boolean detectedHere = ours.apply(s.subType()) && (s.provenance() == null || !s.provenance().signals().contains("manual"));
            if (!detectedHere) out.add(s);
            else if (s.status() == SuggestionStatus.SUGGESTED) {
                if (found != null) out.add(found.withKey(s.key()));
            } else if (s.provenance() != null) {
                out.add(s.withProvenance(found == null ? DetectionMerge.missing(s.provenance())
                        : s.provenance().refreshedFrom(found.provenance())));
            } else out.add(s);
        }
        fresh.values().forEach(s -> out.add(s.withKey(DetectionMerge.free(s.key(), taken))));
        return out;
    }

    private static String id(Taxonomy t) {
        TaxonomySource s = t.source();
        return s == null ? "manual|" + t.key()
                : (s.kind() + "|" + s.dataSourceName() + "|" + s.table() + "|" + s.codeColumn()).toLowerCase(Locale.ROOT);
    }

    private static String pair(Specialization s) {
        return s.subType() + ">" + s.superType();
    }
}

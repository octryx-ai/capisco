package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.*;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static ai.octryx.capisco.ontology.OntologyDraftEdits.free;
import static ai.octryx.capisco.ontology.OntologyDraftEdits.manual;
import static ai.octryx.capisco.ontology.OntologyDraftEdits.text;

/**
 * The editor's changes to taxonomies and is-a links. Concepts may be renamed, added, moved and given synonyms; a
 * concept list is cleaned so codes stay unique and every parent chain ends at a root.
 */
public final class OntologyTaxonomyEdits {

    static final int MAX_SYNONYMS = 50;

    private OntologyTaxonomyEdits() {
    }

    public static List<Taxonomy> apply(List<Taxonomy> stored, List<Taxonomy> edited, String user, String now) {
        Map<String, Taxonomy> wanted = new LinkedHashMap<>();
        edited.forEach(t -> { if (t.key() != null) wanted.putIfAbsent(t.key(), t); });
        List<Taxonomy> out = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        for (Taxonomy kept : stored) {
            Taxonomy change = wanted.get(kept.key());
            if (change == null && manual(kept.provenance())) continue;
            keys.add(kept.key());
            out.add(change == null ? kept : new Taxonomy(kept.key(), text(change.name(), kept.name()),
                    text(change.description(), null), concepts(change.concepts()), kept.source(), kept.status(),
                    kept.provenance()));
        }
        for (Taxonomy added : edited) {
            if (added.key() != null && keys.contains(added.key())) continue;
            String name = text(added.name(), "Taxonomy");
            out.add(new Taxonomy(free(OntologyNames.slug(name), keys), name, text(added.description(), null),
                    concepts(added.concepts()), null, SuggestionStatus.ACCEPTED, Provenance.manual(user, now)));
        }
        return out;
    }

    /** Unique non-blank codes, known parents only, no parent chain that comes back to itself. */
    public static List<Concept> concepts(List<Concept> wanted) {
        Map<String, Concept> byCode = new LinkedHashMap<>();
        for (Concept c : wanted) {
            String code = text(c.code(), null);
            if (code == null || byCode.containsKey(code)) continue;
            Set<String> synonyms = new LinkedHashSet<>();
            c.altLabels().forEach(a -> { if (a != null && !a.isBlank() && synonyms.size() < MAX_SYNONYMS) synonyms.add(a.trim()); });
            byCode.put(code, new Concept(code, text(c.label(), code), List.copyOf(synonyms), text(c.description(), null),
                    text(c.parent(), null)));
        }
        Map<String, String> parents = new HashMap<>();
        byCode.values().forEach(c -> parents.put(c.code(), c.parent() != null && byCode.containsKey(c.parent())
                && !c.parent().equals(c.code()) ? c.parent() : null));
        List<Concept> out = new ArrayList<>();
        for (Concept c : byCode.values()) {
            String parent = cycles(c.code(), parents) ? null : parents.get(c.code());
            if (parent == null) parents.put(c.code(), null);
            out.add(new Concept(c.code(), c.label(), c.altLabels(), c.description(), parent));
        }
        return out;
    }

    private static boolean cycles(String code, Map<String, String> parents) {
        Set<String> seen = new HashSet<>();
        String next = code;
        while (next != null) {
            if (!seen.add(next)) return true;
            next = parents.get(next);
        }
        return false;
    }

    /** Is-a links: hand-made ones come and go with the editor, detected ones stay until rejected. */
    public static List<Specialization> specializations(List<Specialization> stored, List<Specialization> edited,
                                                       Set<String> typeKeys, String user, String now) {
        List<Specialization> out = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        Set<String> pairs = new HashSet<>();
        for (Specialization kept : stored) {
            boolean wanted = edited.stream().anyMatch(s -> kept.key().equals(s.key()));
            if (!wanted && manual(kept.provenance())) continue;
            keys.add(kept.key());
            pairs.add(kept.subType() + ">" + kept.superType());
            out.add(kept);
        }
        for (Specialization added : edited) {
            if (added.key() != null && keys.contains(added.key())) continue;
            if (!typeKeys.contains(added.subType()) || !typeKeys.contains(added.superType())
                    || added.subType().equals(added.superType()) || !pairs.add(added.subType() + ">" + added.superType())) continue;
            out.add(new Specialization(free(OntologyNames.slug(added.subType() + "_is_" + added.superType()), keys),
                    added.subType(), added.superType(), SuggestionStatus.ACCEPTED, Provenance.manual(user, now)));
        }
        return out;
    }
}

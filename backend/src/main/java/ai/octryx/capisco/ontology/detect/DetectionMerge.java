package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.model.*;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Lays a fresh detection over the draft. Accepted and rejected elements keep their decision (only their signals are
 * refreshed), open suggestions are replaced, and what is new is added and counted (taxonomies and is-a links alike, see
 * {@link TaxonomyMerge}), so re-detecting shows differences only.
 */
public final class DetectionMerge {

    public static final String MISSING = "missing-in-source";

    public record Result(OntologyModel model, int newTypes, int newRelations, int newTimeEvents, int newTaxonomies,
                         int newSpecializations) { }

    private DetectionMerge() {
    }

    public static Result merge(OntologyModel existing, OntologyModel detected, String dataSourceName) {
        TaxonomyMerge.Taxonomies taxonomies = TaxonomyMerge.taxonomies(existing.taxonomies(), detected.taxonomies(),
                dataSourceName);
        Map<String, String> typeKeys = new HashMap<>();
        Set<String> taken = new HashSet<>();
        existing.objectTypes().forEach(t -> taken.add(t.key()));
        Map<String, ObjectType> found = new HashMap<>();
        detected.objectTypes().forEach(t -> found.put(typeId(t), t));

        List<ObjectType> types = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (ObjectType t : existing.objectTypes()) {
            ObjectType fresh = found.get(typeId(t));
            boolean ours = dataSourceName.equals(t.dataSourceName());
            if (fresh != null) {
                seen.add(typeId(t));
                typeKeys.put(fresh.key(), t.key());
            }
            if (t.status() == SuggestionStatus.SUGGESTED && ours) {
                if (fresh != null) types.add(TaxonomyMerge.rebind(fresh.withKey(t.key()), taxonomies.keys()));
            } else if (ours && t.provenance() != null) {
                types.add(t.withProvenance(fresh == null ? missing(t.provenance()) : t.provenance().refreshedFrom(fresh.provenance())));
            } else {
                types.add(t);
            }
        }
        int newTypes = 0;
        for (ObjectType fresh : detected.objectTypes()) {
            if (seen.contains(typeId(fresh))) continue;
            String key = free(fresh.key(), taken);
            typeKeys.put(fresh.key(), key);
            types.add(TaxonomyMerge.rebind(fresh.withKey(key), taxonomies.keys()));
            newTypes++;
        }
        Set<String> rejected = new HashSet<>();
        types.stream().filter(t -> t.status() == SuggestionStatus.REJECTED).forEach(t -> rejected.add(t.key()));

        List<RelationType> relations = new ArrayList<>();
        Map<String, RelationType> freshRelations = new HashMap<>();
        Set<String> relationKeys = new HashSet<>();
        existing.relations().forEach(r -> relationKeys.add(r.key()));
        for (RelationType r : detected.relations()) {
            RelationType mapped = remap(r, typeKeys);
            if (!rejected.contains(mapped.sourceType()) && !rejected.contains(mapped.targetType())) {
                freshRelations.put(relationId(mapped), mapped);
            }
        }
        Set<String> typesOfSource = new HashSet<>(typeKeys.values());
        for (RelationType r : existing.relations()) {
            RelationType fresh = freshRelations.remove(relationId(r));
            boolean ours = typesOfSource.contains(r.sourceType()) && !isManual(r.provenance());
            if (r.status() == SuggestionStatus.SUGGESTED && ours) {
                if (fresh != null) relations.add(withKey(fresh, r.key()));
            } else if (ours && r.provenance() != null) {
                relations.add(r.withProvenance(fresh == null ? missing(r.provenance()) : r.provenance().refreshedFrom(fresh.provenance())));
            } else {
                relations.add(r);
            }
        }
        for (RelationType fresh : freshRelations.values()) relations.add(withKey(fresh, free(fresh.key(), relationKeys)));

        List<TimeEvent> events = new ArrayList<>();
        Map<String, TimeEvent> freshEvents = new HashMap<>();
        Set<String> eventKeys = new HashSet<>();
        existing.timeEvents().forEach(e -> eventKeys.add(e.key()));
        for (TimeEvent e : detected.timeEvents()) {
            String owner = typeKeys.getOrDefault(e.objectType(), e.objectType());
            if (!rejected.contains(owner)) freshEvents.put(eventId(e), e.withOwner(owner));
        }
        for (TimeEvent e : existing.timeEvents()) {
            TimeEvent fresh = freshEvents.remove(eventId(e));
            boolean ours = dataSourceName.equals(e.dataSourceName());
            if (e.status() == SuggestionStatus.SUGGESTED && ours) {
                if (fresh != null) events.add(fresh.withKey(e.key()));
            } else if (ours && e.provenance() != null) {
                events.add(e.withProvenance(fresh == null ? missing(e.provenance()) : e.provenance().refreshedFrom(fresh.provenance())));
            } else {
                events.add(e);
            }
        }
        for (TimeEvent fresh : freshEvents.values()) events.add(fresh.withKey(free(fresh.key(), eventKeys)));
        int newRelations = (int) relations.stream().filter(r -> !existing.relation(r.key()).isPresent()).count();
        int newEvents = (int) events.stream().filter(e -> existing.timeEvents().stream().noneMatch(x -> x.key().equals(e.key()))).count();
        List<Specialization> links = TaxonomyMerge.specializations(existing.specializations(), detected.specializations(),
                k -> typeKeys.getOrDefault(k, k), rejected, typesOfSource::contains);
        int newLinks = (int) links.stream().filter(l -> existing.specializations().stream().noneMatch(x -> x.key().equals(l.key()))).count();
        return new Result(new OntologyModel(types, relations, events, taxonomies.list(), links), newTypes, newRelations,
                newEvents, taxonomies.added(), newLinks);
    }

    static Provenance missing(Provenance p) {
        if (p.signals().contains(MISSING)) return p;
        List<String> signals = new ArrayList<>(p.signals());
        signals.add(MISSING);
        return new Provenance(signals, p.score(), p.matchRate(), p.confirmedBy(), p.confirmedAt());
    }

    private static boolean isManual(Provenance p) {
        return p != null && p.signals().contains("manual");
    }

    private static String typeId(ObjectType t) {
        return (t.dataSourceName() + "|" + (t.abstractType() ? "abstract:" + t.key() : t.table())).toLowerCase(Locale.ROOT);
    }

    private static String relationId(RelationType r) {
        return (r.sourceType() + "|" + r.sourceColumn() + "|" + r.targetType() + "|" + r.targetColumn() + "|"
                + r.linkTable()).toLowerCase(Locale.ROOT);
    }

    private static String eventId(TimeEvent e) {
        return (e.dataSourceName() + "|" + e.table() + "|" + e.objectColumn()).toLowerCase(Locale.ROOT);
    }

    private static RelationType remap(RelationType r, Map<String, String> keys) {
        return new RelationType(r.key(), keys.getOrDefault(r.sourceType(), r.sourceType()),
                keys.getOrDefault(r.targetType(), r.targetType()), r.sourceColumn(), r.targetColumn(), r.cardinality(),
                r.linkDatasetKey(), r.linkTable(), r.linkSourceColumn(), r.linkTargetColumn(), r.forwardName(),
                r.backwardName(), r.status(), r.provenance());
    }

    private static RelationType withKey(RelationType r, String key) {
        return new RelationType(key, r.sourceType(), r.targetType(), r.sourceColumn(), r.targetColumn(),
                r.cardinality(), r.linkDatasetKey(), r.linkTable(), r.linkSourceColumn(), r.linkTargetColumn(),
                r.forwardName(), r.backwardName(), r.status(), r.provenance());
    }

    static String free(String base, Set<String> taken) {
        String key = base;
        for (int n = 2; !taken.add(key); n++) key = base + "_" + n;
        return key;
    }
}

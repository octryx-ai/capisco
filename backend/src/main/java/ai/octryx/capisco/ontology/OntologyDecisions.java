package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.*;

import java.util.List;

/** Sets the review status of one element of a draft and records who decided. */
public final class OntologyDecisions {

    public static final List<String> KINDS = List.of("type", "relation", "timeEvent", "taxonomy", "specialization");

    private OntologyDecisions() {
    }

    public static OntologyModel decide(OntologyModel model, String kind, String key, SuggestionStatus decision,
                                       String user, String now) {
        if (!KINDS.contains(kind)) throw new IllegalArgumentException("Unknown element kind '" + kind + "'.");
        boolean[] found = {false};
        List<ObjectType> types = model.objectTypes().stream().map(t -> {
            if (!"type".equals(kind) || !t.key().equals(key)) return t;
            found[0] = true;
            return t.withDecision(decision, decided(t.provenance(), decision, user, now));
        }).toList();
        List<RelationType> relations = model.relations().stream().map(r -> {
            if (!"relation".equals(kind) || !r.key().equals(key)) return r;
            found[0] = true;
            return r.withDecision(decision, decided(r.provenance(), decision, user, now));
        }).toList();
        List<TimeEvent> events = model.timeEvents().stream().map(e -> {
            if (!"timeEvent".equals(kind) || !e.key().equals(key)) return e;
            found[0] = true;
            return e.withDecision(decision, decided(e.provenance(), decision, user, now));
        }).toList();
        List<Taxonomy> taxonomies = model.taxonomies().stream().map(t -> {
            if (!"taxonomy".equals(kind) || !t.key().equals(key)) return t;
            found[0] = true;
            return t.withDecision(decision, decided(t.provenance(), decision, user, now));
        }).toList();
        List<Specialization> links = model.specializations().stream().map(s -> {
            if (!"specialization".equals(kind) || !s.key().equals(key)) return s;
            found[0] = true;
            return s.withDecision(decision, decided(s.provenance(), decision, user, now));
        }).toList();
        if (!found[0]) throw new IllegalArgumentException("No " + kind + " '" + key + "' in the draft.");
        return new OntologyModel(types, relations, events, taxonomies, links);
    }

    private static Provenance decided(Provenance before, SuggestionStatus decision, String user, String now) {
        Provenance base = before == null ? new Provenance(List.of(), 0, null, null, null) : before;
        return decision == SuggestionStatus.SUGGESTED ? base.decidedBy(null, null) : base.decidedBy(user, now);
    }
}

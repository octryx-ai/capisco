package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * A named tree of concepts used to classify objects (product categories, asset classes, risk types). It is versioned
 * with the ontology; {@code source} says where detection found it, null for a hand-made one.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record Taxonomy(String key, String name, String description, List<Concept> concepts, TaxonomySource source,
                       SuggestionStatus status, Provenance provenance) {

    public Taxonomy {
        concepts = concepts == null ? List.of() : List.copyOf(concepts);
        if (status == null) status = SuggestionStatus.SUGGESTED;
    }

    public Optional<Concept> concept(String code) {
        return concepts.stream().filter(c -> c.code().equals(code)).findFirst();
    }

    /** The concept a value names: by code first, then by preferred label or synonym. */
    public Optional<Concept> conceptFor(Object value) {
        if (value == null) return Optional.empty();
        String text = String.valueOf(value);
        Optional<Concept> byCode = concepts.stream().filter(c -> Concept.normal(c.code()).equals(Concept.normal(text))).findFirst();
        return byCode.isPresent() ? byCode : concepts.stream().filter(c -> c.names(text)).findFirst();
    }

    /** The concept and its broader concepts, root first; a broken or cyclic parent chain stops where it breaks. */
    public List<Concept> path(String code) {
        List<Concept> out = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        Optional<Concept> next = concept(code);
        while (next.isPresent() && seen.add(next.get().code())) {
            out.add(0, next.get());
            next = next.get().parent() == null ? Optional.empty() : concept(next.get().parent());
        }
        return out;
    }

    /** The concept with every narrower concept below it. */
    public Set<String> subtree(String code) {
        Map<String, List<String>> children = new HashMap<>();
        concepts.forEach(c -> { if (c.parent() != null) children.computeIfAbsent(c.parent(), k -> new ArrayList<>()).add(c.code()); });
        Set<String> out = new LinkedHashSet<>();
        List<String> queue = new ArrayList<>(List.of(code));
        while (!queue.isEmpty()) {
            String next = queue.remove(0);
            if (out.add(next)) queue.addAll(children.getOrDefault(next, List.of()));
        }
        return out;
    }

    public Taxonomy withDecision(SuggestionStatus decided, Provenance decidedProvenance) {
        return new Taxonomy(key, name, description, concepts, source, decided, decidedProvenance);
    }

    public Taxonomy withProvenance(Provenance next) {
        return withDecision(status, next);
    }

    public Taxonomy withKey(String next) {
        return new Taxonomy(next, name, description, concepts, source, status, provenance);
    }

    public Taxonomy withConcepts(List<Concept> next) {
        return new Taxonomy(key, name, description, next, source, status, provenance);
    }
}

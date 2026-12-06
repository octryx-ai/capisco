package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;
import java.util.Optional;

/**
 * The ontology of one workspace: object types, the relations between them, the time events of their objects, the
 * taxonomies that classify them and the is-a links between types.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record OntologyModel(List<ObjectType> objectTypes, List<RelationType> relations, List<TimeEvent> timeEvents,
                            List<Taxonomy> taxonomies, List<Specialization> specializations) {

    public OntologyModel {
        objectTypes = objectTypes == null ? List.of() : List.copyOf(objectTypes);
        relations = relations == null ? List.of() : List.copyOf(relations);
        timeEvents = timeEvents == null ? List.of() : List.copyOf(timeEvents);
        taxonomies = taxonomies == null ? List.of() : List.copyOf(taxonomies);
        specializations = specializations == null ? List.of() : List.copyOf(specializations);
    }

    public OntologyModel(List<ObjectType> objectTypes, List<RelationType> relations, List<TimeEvent> timeEvents) {
        this(objectTypes, relations, timeEvents, List.of(), List.of());
    }

    public static OntologyModel empty() {
        return new OntologyModel(List.of(), List.of(), List.of());
    }

    public Optional<ObjectType> type(String key) {
        return objectTypes.stream().filter(t -> t.key().equals(key)).findFirst();
    }

    public Optional<RelationType> relation(String key) {
        return relations.stream().filter(r -> r.key().equals(key)).findFirst();
    }

    public Optional<Taxonomy> taxonomy(String key) {
        return taxonomies.stream().filter(t -> t.key().equals(key)).findFirst();
    }

    public OntologyModel withTypes(List<ObjectType> types) {
        return new OntologyModel(types, relations, timeEvents, taxonomies, specializations);
    }

    public OntologyModel withTaxonomies(List<Taxonomy> next) {
        return new OntologyModel(objectTypes, relations, timeEvents, next, specializations);
    }

    public OntologyModel withSpecializations(List<Specialization> next) {
        return new OntologyModel(objectTypes, relations, timeEvents, taxonomies, next);
    }

    /** Only what the review accepted; the runtime never sees suggestions or rejections. */
    public OntologyModel accepted() {
        return new OntologyModel(
                objectTypes.stream().filter(t -> t.status() == SuggestionStatus.ACCEPTED).toList(),
                relations.stream().filter(r -> r.status() == SuggestionStatus.ACCEPTED).toList(),
                timeEvents.stream().filter(e -> e.status() == SuggestionStatus.ACCEPTED).toList(),
                taxonomies.stream().filter(t -> t.status() == SuggestionStatus.ACCEPTED).toList(),
                specializations.stream().filter(s -> s.status() == SuggestionStatus.ACCEPTED).toList());
    }
}

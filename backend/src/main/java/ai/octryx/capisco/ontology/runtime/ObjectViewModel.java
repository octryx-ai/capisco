package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.model.ObjectType;
import ai.octryx.capisco.ontology.model.PropertyKind;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/** What the object runtime answers: types, object references, the object page and its parts, facets. */
public final class ObjectViewModel {

    private ObjectViewModel() {
    }

    /** A type with its parent in the is-a hierarchy; an abstract type has no rows of its own. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record TypeInfo(String key, String name, String plural, String icon, String page, String parent,
                           boolean abstractType) {
        static TypeInfo of(ObjectType type) {
            return new TypeInfo(type.key(), type.name(), type.plural(), type.icon(), type.page(), null, type.abstractType());
        }

        static TypeInfo of(ObjectType type, TypeHierarchy hierarchy) {
            return new TypeInfo(type.key(), type.name(), type.plural(), type.icon(), type.page(),
                    hierarchy.parentOf(type.key()).orElse(null), type.abstractType());
        }
    }

    /** One step of a concept path. */
    public record ConceptStep(String code, String label) { }

    /** The concept a classified property names, with its broader concepts, root first. */
    public record ConceptPath(String taxonomy, String taxonomyName, String property, List<ConceptStep> path) { }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PropertyValue(String column, String label, PropertyKind kind, Object value, ConceptPath concept) {
        public PropertyValue(String column, String label, PropertyKind kind, Object value) {
            this(column, label, kind, value, null);
        }
    }

    /** An object as lists show it: its title (never only its key when something better names it) and key values. */
    public record ObjectRef(String type, String id, String title, List<PropertyValue> properties) {
        public ObjectRef(String type, String id, String title) {
            this(type, id, title, List.of());
        }
    }

    public record SearchHit(TypeInfo type, String id, String title, List<PropertyValue> properties) { }

    /** A column of a related-objects table. */
    public record Column(String column, String label, PropertyKind kind) { }

    /**
     * Related objects along one relation in one direction: up to the limit, with the total count; {@code more} says
     * the limit cut the list.
     */
    public record RelatedObjects(String relation, String name, String direction, TypeInfo type, List<ObjectRef> items,
                                 boolean more, boolean unavailable, long total, List<Column> columns) { }

    public record TimelineEntry(String event, String name, Object time, Object title) { }

    public record ActionInfo(String key, String label, String icon) { }

    public record ObjectView(TypeInfo type, List<TypeInfo> lineage, String id, String title,
                             List<PropertyValue> properties, List<ConceptPath> concepts, List<RelatedObjects> relations,
                             List<TimelineEntry> timeline, List<ActionInfo> actions) { }

    /** Where a grid column links: the object type its values are keys of, and that type's custom page if any. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record LinkTarget(String type, String page) { }

    /** A concept in a facet: objects classified exactly here ({@code count}) and here or below ({@code total}). */
    public record FacetNode(String code, String label, String parent, long count, long total) { }

    /** One taxonomy as a tree facet; {@code unmapped} counts objects whose value names no concept. */
    public record Facet(String taxonomy, String name, List<FacetNode> nodes, long unmapped) { }

    static String text(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}

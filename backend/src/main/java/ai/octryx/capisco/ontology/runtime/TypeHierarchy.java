package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.model.*;

import java.util.*;

/**
 * The is-a structure of a visible ontology. A type inherits the properties, relations, time events and actions of
 * its ancestors; an abstract type's objects are those of its nearest concrete descendants.
 */
public final class TypeHierarchy {

    /** A property as a type sees it, with the type that declares it. */
    public record Inherited(ObjectProperty property, String declaredBy) { }

    private final VisibleOntology ontology;
    private final Map<String, String> parent = new HashMap<>();

    TypeHierarchy(VisibleOntology ontology) {
        this.ontology = ontology;
        ontology.specializations().forEach(s -> parent.putIfAbsent(s.subType(), s.superType()));
    }

    public Optional<String> parentOf(String type) {
        return Optional.ofNullable(parent.get(type));
    }

    /** The type and its ancestors, nearest first; a broken chain stops where it breaks. */
    public List<ObjectType> chain(String type) {
        List<ObjectType> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (String next = type; next != null && seen.add(next); next = parent.get(next)) {
            ontology.type(next).ifPresent(out::add);
        }
        return out;
    }

    public Set<String> chainKeys(String type) {
        Set<String> keys = new LinkedHashSet<>();
        chain(type).forEach(t -> keys.add(t.key()));
        return keys;
    }

    public List<ObjectType> children(String type) {
        return ontology.types().stream().filter(t -> type.equals(parent.get(t.key()))).toList();
    }

    /** The types whose rows make up this type: itself when concrete, else its nearest concrete descendants. */
    public List<ObjectType> concrete(String type) {
        Optional<ObjectType> t = ontology.type(type);
        if (t.isEmpty()) return List.of();
        if (!t.get().abstractType()) return List.of(t.get());
        List<ObjectType> out = new ArrayList<>();
        Set<String> seen = new HashSet<>(Set.of(type));
        Deque<String> queue = new ArrayDeque<>(List.of(type));
        while (!queue.isEmpty()) {
            for (ObjectType child : children(queue.poll())) {
                if (!seen.add(child.key())) continue;
                if (child.abstractType()) queue.add(child.key());
                else out.add(child);
            }
        }
        return out;
    }

    /** Concrete descendants that share this concrete type's key: its rows that are also one of them. */
    public List<ObjectType> specializations(String type) {
        Optional<ObjectType> t = ontology.type(type);
        if (t.isEmpty() || t.get().abstractType()) return List.of();
        return children(type).stream().filter(c -> !c.abstractType()).toList();
    }

    /** The nearest concrete ancestor, whose dataset holds this type's rows too. */
    public Optional<ObjectType> concreteAncestor(String type) {
        return chain(type).stream().skip(1).filter(a -> !a.abstractType()).findFirst();
    }

    /** Own properties first, then inherited ones not shadowed by a column of the same name. */
    public List<Inherited> properties(String type) {
        List<Inherited> out = new ArrayList<>();
        Set<String> columns = new HashSet<>();
        for (ObjectType t : chain(type)) {
            for (ObjectProperty p : t.properties()) {
                if (columns.add(p.column().toLowerCase(Locale.ROOT))) out.add(new Inherited(p, t.key()));
            }
        }
        return out;
    }

    public List<RelationType> relations(String type) {
        Set<String> keys = chainKeys(type);
        return ontology.relations().stream().filter(r -> keys.contains(r.sourceType()) || keys.contains(r.targetType())).toList();
    }

    public List<TimeEvent> timeEvents(String type) {
        Set<String> keys = chainKeys(type);
        return ontology.timeEvents().stream().filter(e -> keys.contains(e.objectType())).toList();
    }

    public List<ObjectAction> actions(String type) {
        List<ObjectAction> out = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        chain(type).forEach(t -> t.actions().forEach(a -> { if (keys.add(a.key())) out.add(a); }));
        return out;
    }

    /** The column that names objects of the type: its own title, else the nearest ancestor's real title. */
    public Optional<String> titleColumn(String type) {
        return chain(type).stream().filter(t -> !t.titledByKey()).map(ObjectType::titleColumn).findFirst();
    }
}

package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.*;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/**
 * What record fields need before a publish: valid keys unique along the type's is-a chain, a taxonomy or target type
 * that is part of the model, and the same kind and target as in the published version, so stored values stay valid.
 */
public final class OntologyFieldValidation {

    private OntologyFieldValidation() {
    }

    public static List<String> problems(OntologyModel accepted, OntologyModel published) {
        List<String> problems = new ArrayList<>();
        for (ObjectType type : accepted.objectTypes()) {
            Set<String> chain = new HashSet<>();
            ancestors(accepted, type).forEach(a -> a.fields().forEach(f -> chain.add(f.key())));
            Set<String> own = new HashSet<>();
            for (ObjectField field : type.fields()) {
                String where = "Field '" + field.key() + "' of '" + type.key() + "'";
                if (!OntologyNames.isKey(field.key()) || !own.add(field.key()) || chain.contains(field.key())) {
                    problems.add(where + ": invalid or duplicate key");
                }
                if (field.kind() == FieldKind.CHOICE && (field.taxonomy() == null || accepted.taxonomy(field.taxonomy()).isEmpty())) {
                    problems.add(where + ": a choice needs an accepted taxonomy");
                }
                if (field.kind() == FieldKind.OBJECT && (field.targetType() == null || accepted.type(field.targetType()).isEmpty())) {
                    problems.add(where + ": an object field needs an accepted target type");
                }
                previous(published, type.key(), field.key()).filter(p -> !compatible(p, field)).ifPresent(p ->
                        problems.add(where + ": was published as " + p.kind() + describe(p)
                                + "; retire it and add a new field instead"));
            }
        }
        return problems;
    }

    private static boolean compatible(ObjectField before, ObjectField now) {
        return before.kind() == now.kind() && Objects.equals(before.taxonomy(), now.taxonomy())
                && Objects.equals(before.targetType(), now.targetType());
    }

    private static String describe(ObjectField f) {
        if (f.taxonomy() != null) return " of '" + f.taxonomy() + "'";
        return f.targetType() == null ? "" : " of '" + f.targetType() + "'";
    }

    private static Optional<ObjectField> previous(OntologyModel published, String type, String key) {
        return published.type(type).flatMap(t -> t.fields().stream().filter(f -> f.key().equals(key)).findFirst());
    }

    /** The super types of a type, nearest first, following accepted is-a links. */
    static List<ObjectType> ancestors(OntologyModel accepted, ObjectType type) {
        List<ObjectType> out = new ArrayList<>();
        Set<String> seen = new HashSet<>(Set.of(type.key()));
        for (String next = superOf(accepted, type.key()); next != null && seen.add(next); next = superOf(accepted, next)) {
            accepted.type(next).ifPresent(out::add);
        }
        return out;
    }

    private static String superOf(OntologyModel accepted, String type) {
        return accepted.specializations().stream().filter(s -> s.subType().equals(type))
                .map(Specialization::superType).findFirst().orElse(null);
    }
}

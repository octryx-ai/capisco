package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.model.FieldAudience;
import ai.octryx.capisco.ontology.model.ObjectField;
import ai.octryx.capisco.ontology.model.ObjectType;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * The record fields an object has under its most specific type, each with the type that declares it, and what the
 * caller may do with them: builders and administrators reach every field, members those meant for members.
 */
record FieldScope(Long ontologyId, Long workspaceId, ObjectType type, String objectId, List<Declared> fields,
                  boolean builder, String workflow) {

    record Declared(ObjectField field, String typeKey) { }

    static FieldScope of(Long ontologyId, Long workspaceId, TypeHierarchy hierarchy, ObjectType type, String objectId,
                         boolean builder) {
        List<Declared> out = new ArrayList<>();
        String workflow = null;
        for (ObjectType t : hierarchy.chain(type.key())) {
            t.fields().stream().filter(f -> !f.retired()).forEach(f -> out.add(new Declared(f, t.key())));
            if (workflow == null) workflow = t.fieldsWorkflow();
        }
        return new FieldScope(ontologyId, workspaceId, type, objectId, out, builder, workflow);
    }

    List<String> typeKeys() {
        return fields.stream().map(Declared::typeKey).distinct().toList();
    }

    List<Declared> readable() {
        return fields.stream().filter(d -> builder || d.field().readers() == FieldAudience.MEMBERS).toList();
    }

    boolean editable(ObjectField field) {
        return builder || (field.readers() == FieldAudience.MEMBERS && field.editors() == FieldAudience.MEMBERS);
    }

    Optional<Declared> find(String key) {
        return fields.stream().filter(d -> d.field().key().equals(key)).findFirst();
    }
}

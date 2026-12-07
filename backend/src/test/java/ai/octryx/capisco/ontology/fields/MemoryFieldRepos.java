package ai.octryx.capisco.ontology.fields;

import ai.octryx.capisco.ontology.Stub;

import java.lang.reflect.Field;
import java.util.*;

/** Field values and changes kept in lists, behind the two repository interfaces. */
public final class MemoryFieldRepos {

    public final List<ObjectFieldValue> values = new ArrayList<>();
    public final List<ObjectFieldChange> changes = new ArrayList<>();
    private long next = 1;

    public ObjectFieldValueRepository values() {
        return Stub.of(ObjectFieldValueRepository.class)
                .on("save", a -> { ObjectFieldValue v = (ObjectFieldValue) a[0]; if (v.getId() == null) { id(v); values.add(v); } return v; })
                .on("delete", a -> { values.remove(a[0]); return null; })
                .on("findByOntologyIdAndTypeKeyInAndObjectId", a -> values.stream().filter(v -> v.getOntologyId().equals(a[0])
                        && ((Collection<?>) a[1]).contains(v.getTypeKey()) && v.getObjectId().equals(a[2])).toList())
                .on("findByOntologyIdAndTypeKeyInAndObjectIdIn", a -> values.stream().filter(v -> v.getOntologyId().equals(a[0])
                        && ((Collection<?>) a[1]).contains(v.getTypeKey()) && ((Collection<?>) a[2]).contains(v.getObjectId())).toList())
                .on("findTop1000ByOntologyIdAndTypeKeyAndFieldKeyAndTextValue", a -> values.stream().filter(v ->
                        v.getOntologyId().equals(a[0]) && v.getTypeKey().equals(a[1]) && v.getFieldKey().equals(a[2])
                                && Objects.equals(v.getTextValue(), a[3])).toList())
                .get();
    }

    public ObjectFieldChangeRepository changes() {
        return Stub.of(ObjectFieldChangeRepository.class)
                .on("save", a -> { changes.add((ObjectFieldChange) a[0]); return a[0]; })
                .on("findTop100ByOntologyIdAndTypeKeyInAndObjectIdOrderByChangedAtDescIdDesc", a -> {
                    List<ObjectFieldChange> out = new ArrayList<>(changes.stream().filter(c ->
                            ((Collection<?>) a[1]).contains(c.getTypeKey()) && c.getObjectId().equals(a[2])).toList());
                    Collections.reverse(out);
                    return out;
                }).get();
    }

    private void id(ObjectFieldValue v) {
        try {
            Field f = ObjectFieldValue.class.getDeclaredField("id");
            f.setAccessible(true);
            f.set(v, next++);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }
}

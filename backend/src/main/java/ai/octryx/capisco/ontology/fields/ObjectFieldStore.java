package ai.octryx.capisco.ontology.fields;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.ontology.model.ObjectField;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.*;

/**
 * Stores record field values. Every change writes the old and the new value to the field history and to the audit
 * trail; writing a value that is already stored changes nothing.
 */
@Service
public class ObjectFieldStore {

    /** One field to write: the type that declares it and its checked value. */
    public record Target(ObjectField field, String typeKey, FieldValues.Canonical value) { }

    /** A change that was written. */
    public record Changed(String field, String before, String after) { }

    private final ObjectFieldValueRepository values;
    private final ObjectFieldChangeRepository changes;
    private final AuditTrailService audit;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public ObjectFieldStore(ObjectFieldValueRepository values, ObjectFieldChangeRepository changes,
                            AuditTrailService audit) {
        this(values, changes, audit, Clock.systemUTC());
    }

    ObjectFieldStore(ObjectFieldValueRepository values, ObjectFieldChangeRepository changes, AuditTrailService audit,
                     Clock clock) {
        this.values = values;
        this.changes = changes;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional
    public List<Changed> write(Long ontologyId, String objectId, List<Target> targets, String user, String source) {
        Set<String> typeKeys = new HashSet<>();
        targets.forEach(t -> typeKeys.add(t.typeKey()));
        Map<String, ObjectFieldValue> stored = new HashMap<>();
        values.findByOntologyIdAndTypeKeyInAndObjectId(ontologyId, typeKeys, objectId)
                .forEach(v -> stored.put(v.getTypeKey() + ":" + v.getFieldKey(), v));
        Instant now = clock.instant();
        List<Changed> out = new ArrayList<>();
        for (Target target : targets) {
            ObjectFieldValue current = stored.get(target.typeKey() + ":" + target.field().key());
            String before = current == null ? null : current.getTextValue();
            String after = target.value().text();
            if (Objects.equals(before, after)) continue;
            if (after == null) {
                values.delete(current);
            } else {
                ObjectFieldValue row = current != null ? current
                        : new ObjectFieldValue(ontologyId, target.typeKey(), objectId, target.field().key());
                row.set(target.value(), user, now);
                values.save(row);
            }
            ObjectFieldValue at = current != null ? current
                    : new ObjectFieldValue(ontologyId, target.typeKey(), objectId, target.field().key());
            changes.save(new ObjectFieldChange(at, before, after, user, now, source));
            audit.record("FIELD_CHANGE", "OBJECT", target.typeKey() + "/" + objectId,
                    target.field().key() + ": " + shown(before) + " -> " + shown(after) + (source == null ? "" : " (" + source + ")"));
            out.add(new Changed(target.field().key(), before, after));
        }
        return out;
    }

    /** The stored values of one object, by field key. */
    @Transactional(readOnly = true)
    public Map<String, ObjectFieldValue> values(Long ontologyId, Collection<String> typeKeys, String objectId) {
        Map<String, ObjectFieldValue> out = new HashMap<>();
        values.findByOntologyIdAndTypeKeyInAndObjectId(ontologyId, typeKeys, objectId).forEach(v -> out.put(v.getFieldKey(), v));
        return out;
    }

    /** The stored values of many objects, by object id and field key. */
    @Transactional(readOnly = true)
    public Map<String, Map<String, String>> values(Long ontologyId, Collection<String> typeKeys, Collection<String> objectIds) {
        Map<String, Map<String, String>> out = new HashMap<>();
        if (objectIds.isEmpty()) return out;
        values.findByOntologyIdAndTypeKeyInAndObjectIdIn(ontologyId, typeKeys, objectIds).forEach(v ->
                out.computeIfAbsent(v.getObjectId(), k -> new HashMap<>()).put(v.getFieldKey(), v.getTextValue()));
        return out;
    }

    /** Up to 1,000 objects whose field holds exactly this canonical value. */
    @Transactional(readOnly = true)
    public List<String> objectsWith(Long ontologyId, String typeKey, String fieldKey, String value) {
        return values.findTop1000ByOntologyIdAndTypeKeyAndFieldKeyAndTextValue(ontologyId, typeKey, fieldKey, value)
                .stream().map(ObjectFieldValue::getObjectId).toList();
    }

    @Transactional(readOnly = true)
    public List<ObjectFieldChange> history(Long ontologyId, Collection<String> typeKeys, String objectId) {
        return changes.findTop100ByOntologyIdAndTypeKeyInAndObjectIdOrderByChangedAtDescIdDesc(ontologyId, typeKeys, objectId);
    }

    private static String shown(String value) {
        if (value == null) return "(empty)";
        return value.length() > 80 ? value.substring(0, 80) + "..." : value;
    }
}

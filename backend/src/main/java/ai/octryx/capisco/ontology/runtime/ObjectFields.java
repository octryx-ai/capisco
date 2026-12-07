package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyOwners;
import ai.octryx.capisco.ontology.OntologyScope;
import ai.octryx.capisco.ontology.OntologyVersionService;
import ai.octryx.capisco.ontology.fields.FieldValueException;
import ai.octryx.capisco.ontology.fields.FieldValues;
import ai.octryx.capisco.ontology.fields.ObjectFieldStore;
import ai.octryx.capisco.ontology.fields.ObjectFieldStore.Changed;
import ai.octryx.capisco.ontology.fields.ObjectFieldValue;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.ontology.runtime.FieldViewModel.*;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.workflow.event.CoreEvents;
import ai.octryx.capisco.workflow.event.WorkspaceEvents;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Record fields at runtime: an object's fields as the caller may see them, their history, and writes. A user's write
 * needs the object to be visible to them and the field to be open to them; every write is checked by its field's kind.
 */
@Service
public class ObjectFields {

    private final OntologyRuntime runtime;
    private final OntologyOwners owners;
    private final OntologyVersionService versions;
    private final ObjectRows rows;
    private final ObjectFieldStore store;
    private final WorkspaceAccess access;
    private final UserRepository users;
    private final WorkspaceEvents events;

    public ObjectFields(OntologyRuntime runtime, OntologyOwners owners, OntologyVersionService versions, ObjectRows rows,
                        ObjectFieldStore store, WorkspaceAccess access, UserRepository users, WorkspaceEvents events) {
        this.runtime = runtime;
        this.owners = owners;
        this.versions = versions;
        this.rows = rows;
        this.store = store;
        this.access = access;
        this.users = users;
        this.events = events;
    }

    /** A loaded object with its fields; {@code ontology} is what the caller may see. */
    private record Bound(VisibleOntology ontology, FieldScope scope, Map<String, Object> row) { }

    public ObjectFieldsView view(String workspace, String typeKey, String id) {
        Bound b = bind(workspace, typeKey, id);
        Map<String, ObjectFieldValue> stored = store.values(b.scope().ontologyId(), b.scope().typeKeys(), b.scope().objectId());
        List<FieldValue> out = new ArrayList<>();
        for (FieldScope.Declared d : b.scope().readable()) {
            ObjectFieldValue v = stored.get(d.field().key());
            String value = v == null ? null : v.getTextValue();
            out.add(new FieldValue(info(b, d.field()), value, display(b.ontology(), d.field(), value)));
        }
        return new ObjectFieldsView(b.scope().type().key(), b.scope().objectId(), out, b.scope().workflow());
    }

    public List<HistoryEntry> history(String workspace, String typeKey, String id) {
        Bound b = bind(workspace, typeKey, id);
        Map<String, ObjectField> readable = new HashMap<>();
        b.scope().readable().forEach(d -> readable.put(d.field().key(), d.field()));
        Map<String, String> shown = new HashMap<>();
        java.util.function.BiFunction<ObjectField, String, String> show = (f, v) -> v == null ? null
                : shown.computeIfAbsent(f.key() + "\u0000" + v, k -> Objects.requireNonNullElse(display(b.ontology(), f, v), v));
        return store.history(b.scope().ontologyId(), b.scope().typeKeys(), b.scope().objectId()).stream()
                .filter(c -> readable.containsKey(c.getFieldKey())).map(c -> {
                    ObjectField f = readable.get(c.getFieldKey());
                    return new HistoryEntry(c.getFieldKey(), f.label(), f.kind(), show.apply(f, c.getOldValue()),
                            show.apply(f, c.getNewValue()), c.getChangedBy(), c.getChangedAt(), c.getSource());
                }).toList();
    }

    /** The readable values of one object by field key, for a workflow or a template. */
    public Map<String, Object> values(String workspace, String typeKey, String id) {
        Map<String, Object> out = new LinkedHashMap<>();
        view(workspace, typeKey, id).fields().forEach(f -> out.put(f.field().key(), f.display() != null ? f.display() : f.value()));
        return out;
    }

    /**
     * The readable fields of a type and their shown values for many objects of it, for a list; with {@code field} and
     * {@code value} also the objects whose field holds that value (at most 1,000).
     */
    public record ListFields(List<ObjectField> fields, Map<String, Map<String, String>> shown, List<String> matching,
                             Long workspaceId) { }

    public ListFields forList(VisibleOntology ontology, ObjectType type, Collection<String> ids, String field, String value) {
        OntologyScope ws = owners.scope(ontology.workspace());
        OntologyScope scope = owners.runtimeScope(ws).orElseThrow();
        FieldScope fs = FieldScope.of(scope.ontologyId(), ws.workspaceId(), ontology.hierarchy(), type, null,
                access.canBuildIn(ws.workspaceId()));
        List<FieldScope.Declared> readable = fs.readable();
        List<String> matching = null;
        if (field != null && !field.isBlank()) {
            FieldScope.Declared d = readable.stream().filter(r -> r.field().key().equals(field)).findFirst()
                    .orElseThrow(() -> new FieldValueException(field, "No field '" + field + "'."));
            FieldValues.Canonical wanted = FieldValues.canonical(d.field(), value, lookups(ontology));
            matching = wanted.empty() ? List.of() : store.objectsWith(fs.ontologyId(), d.typeKey(), field, wanted.text());
        }
        Set<String> all = new LinkedHashSet<>(ids);
        if (matching != null) all.addAll(matching);
        Map<String, Map<String, String>> stored = store.values(fs.ontologyId(), fs.typeKeys(), all);
        Map<String, Map<String, String>> shown = new HashMap<>();
        stored.forEach((id, byField) -> {
            Map<String, String> row = new HashMap<>();
            for (FieldScope.Declared d : readable) {
                String v = byField.get(d.field().key());
                if (v == null) continue;
                String display = d.field().kind() == FieldKind.CHOICE ? display(ontology, d.field(), v) : null;
                row.put(d.field().key(), display != null ? display : v);
            }
            shown.put(id, row);
        });
        return new ListFields(readable.stream().map(FieldScope.Declared::field).toList(), shown, matching, ws.workspaceId());
    }

    /** An object the caller may see: the workspace it is used in, its type with its super types, and its id. */
    public record Subject(long workspaceId, String type, List<String> typeKeys, String id) { }

    public Subject subject(String workspace, String typeKey, String id) {
        Bound b = bind(workspace, typeKey, id);
        List<String> chain = b.ontology().hierarchy().chain(b.scope().type().key()).stream().map(ObjectType::key).toList();
        return new Subject(b.scope().workspaceId(), b.scope().type().key(), chain, b.scope().objectId());
    }

    /** Every stored value of one object, for a run without a user. */
    public Map<String, Object> valuesAsSystem(Long workspaceId, String typeKey, String id) {
        SystemBound b = systemBind(workspaceId, typeKey, id);
        Map<String, ObjectFieldValue> stored = store.values(b.scope().ontologyId(), b.scope().typeKeys(), id);
        Map<String, Object> out = new LinkedHashMap<>();
        b.scope().fields().forEach(d -> {
            ObjectFieldValue v = stored.get(d.field().key());
            String value = v == null ? null : v.getTextValue();
            String shown = d.field().kind() == FieldKind.CHOICE ? display(b.ontology(), d.field(), value) : null;
            out.put(d.field().key(), shown != null ? shown : value);
        });
        return out;
    }

    /** Writes fields in the signed-in user's name; a field closed to them refuses the whole write. */
    @Transactional
    public List<Changed> set(String workspace, String typeKey, String id, Map<String, Object> wanted, String source) {
        Bound b = bind(workspace, typeKey, id);
        for (String key : wanted.keySet()) {
            FieldScope.Declared d = b.scope().find(key).orElseThrow(() -> new FieldValueException(key, "No field '" + key + "'."));
            if (!b.scope().editable(d.field())) throw new AccessDeniedException("You may not change " + d.field().label() + ".");
        }
        return write(b.scope(), wanted, lookups(b.ontology()), access.username(), source);
    }

    /**
     * Checks a write before the save workflow runs, without writing: one message per refused field, empty when the
     * workflow may go ahead.
     */
    public Map<String, String> check(String workspace, String typeKey, String id, Map<String, Object> wanted) {
        Bound b = bind(workspace, typeKey, id);
        FieldValues.Lookups lookups = lookups(b.ontology());
        Map<String, String> problems = new LinkedHashMap<>();
        wanted.forEach((key, raw) -> {
            Optional<FieldScope.Declared> d = b.scope().find(key);
            if (d.isEmpty()) problems.put(key, "No field '" + key + "'.");
            else if (!b.scope().editable(d.get().field())) problems.put(key, "You may not change " + d.get().field().label() + ".");
            else {
                try {
                    FieldValues.canonical(d.get().field(), raw, lookups);
                } catch (FieldValueException refused) {
                    problems.put(key, refused.getMessage());
                }
            }
        });
        return problems;
    }

    /** Writes fields for a run without a user, as the workflow of the workspace that owns it; the object is not looked up. */
    @Transactional
    public List<Changed> setAsSystem(Long workspaceId, String typeKey, String id, Map<String, Object> wanted, String source) {
        SystemBound b = systemBind(workspaceId, typeKey, id);
        VisibleOntology ontology = b.ontology();
        FieldScope fields = b.scope();
        for (String key : wanted.keySet()) fields.find(key).orElseThrow(() -> new FieldValueException(key, "No field '" + key + "'."));
        FieldValues.Lookups lookups = new FieldValues.Lookups() {
            @Override public Optional<Taxonomy> taxonomy(String key) { return ontology.taxonomy(key); }
            @Override public boolean objectExists(String t, String objectId) { return ontology.type(t).isPresent(); }
            @Override public boolean userExists(String name) { return users.findByUsername(name).isPresent(); }
        };
        return write(fields, wanted, lookups, "system", source);
    }

    private List<Changed> write(FieldScope scope, Map<String, Object> wanted, FieldValues.Lookups lookups, String user,
                                String source) {
        List<ObjectFieldStore.Target> targets = new ArrayList<>();
        wanted.forEach((key, raw) -> {
            FieldScope.Declared d = scope.find(key).orElseThrow();
            targets.add(new ObjectFieldStore.Target(d.field(), d.typeKey(), FieldValues.canonical(d.field(), raw, lookups)));
        });
        List<Changed> changed = store.write(scope.ontologyId(), scope.objectId(), targets, user, source);
        if (!changed.isEmpty() && scope.workspaceId() != null) {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("objectType", scope.type().key());
            payload.put("objectId", scope.objectId());
            payload.put("fields", changed.stream().map(Changed::field).toList());
            Map<String, Object> after = new LinkedHashMap<>();
            changed.forEach(c -> after.put(c.field(), c.after()));
            payload.put("values", after);
            payload.put("actor", user);
            events.publish(CoreEvents.FIELDS_CHANGED, scope.workspaceId(), payload,
                    "fields:" + scope.ontologyId() + ":" + scope.type().key() + ":" + scope.objectId() + ":" + UUID.randomUUID());
        }
        return changed;
    }

    private record SystemBound(VisibleOntology ontology, FieldScope scope) { }

    /** The published model of the workflow's workspace, without the dataset checks a user gets. */
    private SystemBound systemBind(Long workspaceId, String typeKey, String id) {
        OntologyScope ws = owners.scopeOf(workspaceId);
        OntologyScope scope = owners.runtimeScope(ws).orElseThrow();
        OntologyModel model = versions.published(scope).accepted();
        VisibleOntology ontology = new VisibleOntology(ws.key(), model.objectTypes(), model.relations(), model.timeEvents(),
                Map.of(), model.taxonomies(), model.specializations());
        ObjectType type = ontology.type(typeKey).orElseThrow(() -> new ObjectNotFoundException("No object type " + typeKey));
        return new SystemBound(ontology, FieldScope.of(scope.ontologyId(), ws.workspaceId(), ontology.hierarchy(), type, id, true));
    }

    private Bound bind(String workspace, String typeKey, String id) {
        VisibleOntology ontology = runtime.visible(workspace);
        TypeHierarchy hierarchy = ontology.hierarchy();
        ObjectRowLoader.Loaded loaded = new ObjectRowLoader(ontology, hierarchy, rows).load(typeKey, id);
        OntologyScope ws = owners.scope(workspace);
        OntologyScope scope = owners.runtimeScope(ws).orElseThrow();
        String objectId = ObjectViewModel.text(loaded.row().get(loaded.type().keyColumn()));
        return new Bound(ontology, FieldScope.of(scope.ontologyId(), ws.workspaceId(), hierarchy, loaded.type(), objectId,
                access.canBuildIn(ws.workspaceId())), loaded.row());
    }

    private FieldInfo info(Bound b, ObjectField f) {
        List<Option> options = f.kind() != FieldKind.CHOICE ? null : b.ontology().taxonomy(f.taxonomy())
                .map(t -> t.concepts().stream().map(c -> new Option(c.code(), c.label())).toList()).orElse(List.of());
        return new FieldInfo(f.key(), f.label(), f.kind(), f.targetType(), f.required(), f.help(), options,
                b.scope().editable(f) && b.scope().workflow() != null);
    }

    private String display(VisibleOntology ontology, ObjectField f, String value) {
        if (value == null) return null;
        return switch (f.kind()) {
            case CHOICE -> ontology.taxonomy(f.taxonomy()).flatMap(t -> t.concept(value)).map(Concept::label).orElse(value);
            case OBJECT -> title(ontology, f.targetType(), value);
            default -> null;
        };
    }

    private String title(VisibleOntology ontology, String type, String id) {
        try {
            TypeHierarchy hierarchy = ontology.hierarchy();
            ObjectRowLoader.Loaded target = new ObjectRowLoader(ontology, hierarchy, rows).load(type, id);
            return new ObjectTitles(ontology, hierarchy, rows).titles(target.type(), List.of(target.row()), null).get(0);
        } catch (ObjectNotFoundException | IllegalStateException gone) {
            return id;
        }
    }

    private FieldValues.Lookups lookups(VisibleOntology ontology) {
        return new FieldValues.Lookups() {
            @Override public Optional<Taxonomy> taxonomy(String key) { return ontology.taxonomy(key); }

            @Override public boolean objectExists(String type, String id) {
                try {
                    new ObjectRowLoader(ontology, ontology.hierarchy(), rows).load(type, id);
                    return true;
                } catch (ObjectNotFoundException | IllegalStateException missing) {
                    return false;
                }
            }

            @Override public boolean userExists(String name) { return users.findByUsername(name).isPresent(); }
        };
    }
}

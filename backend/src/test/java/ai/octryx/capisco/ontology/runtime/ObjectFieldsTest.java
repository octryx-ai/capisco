package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyTestDb;
import ai.octryx.capisco.ontology.Stub;
import ai.octryx.capisco.ontology.fields.FieldValueException;
import ai.octryx.capisco.ontology.fields.MemoryFieldRepos;
import ai.octryx.capisco.ontology.fields.ObjectFieldStore;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.workflow.event.WorkspaceEvents;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Record fields on plant objects: members read and change member fields, builders also theirs; values are checked by
 * kind against what the reader may see, subtypes share their super type's fields, and every change is kept.
 */
class ObjectFieldsTest {

    final TenantRowsOnH2 db = new TenantRowsOnH2();
    final OntologyTestDb test = new OntologyTestDb();
    final MemoryFieldRepos repos = new MemoryFieldRepos();
    final List<Map<String, Object>> published = new ArrayList<>();
    ObjectFields fields;
    long workspace;

    static VisibleOntology withFields() {
        VisibleOntology plain = PlantOntology.visible();
        List<ObjectType> types = plain.types().stream().map(t -> !t.key().equals("asset") ? t : t.withFields(List.of(
                new ObjectField("class", "Class", FieldKind.CHOICE, "asset_class", null, false, null, null, false, null),
                new ObjectField("note", "Note", FieldKind.TEXT, null, null, false, null, null, false, null),
                new ObjectField("replaces", "Replaces", FieldKind.OBJECT, null, "asset", false, null, null, false, null),
                new ObjectField("budget", "Budget", FieldKind.NUMBER, null, null, false, FieldAudience.BUILDERS,
                        FieldAudience.BUILDERS, false, null),
                new ObjectField("old", "Old", FieldKind.TEXT, null, null, false, null, null, true, null)), "Save asset")).toList();
        return new VisibleOntology("plant", types, plain.relations(), plain.timeEvents(), plain.datasets(),
                plain.taxonomies(), plain.specializations());
    }

    @BeforeEach
    void setUp() {
        PlantOntology.schema(db);
        workspace = test.db.workspace("plant");
        test.owners.ensureOntology(test.scope("plant"));
        OntologyRuntime runtime = new OntologyRuntime(null, null, null, null, null) {
            @Override public VisibleOntology visible(String ws) { return withFields(); }
        };
        WorkspaceEvents events = new WorkspaceEvents(null, null, null, null, null, null) {
            @Override public void publish(String type, long ws, Map<String, Object> payload, String key) {
                published.add(Map.of("type", type, "workspace", ws, "payload", payload));
            }
        };
        User ann = new User();
        ann.setUsername("ann");
        UserRepository users = Stub.of(UserRepository.class).on("findByUsername",
                a -> "ann".equals(a[0]) ? Optional.of(ann) : Optional.empty()).get();
        ObjectFieldStore store = new ObjectFieldStore(repos.values(), repos.changes(), test.db.audit);
        fields = new ObjectFields(runtime, test.owners, test.service(), db.rows(), store, test.db.access, users, events);
        db.signInToTenant("A");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private Map<String, String> shown(String type, String id) {
        Map<String, String> out = new LinkedHashMap<>();
        fields.view("plant", type, id).fields().forEach(f -> out.put(f.field().key(), f.display() != null ? f.display() : f.value()));
        return out;
    }

    @Test
    @DisplayName("A member changes member fields; values are checked, shown by label or title, kept in the history")
    void memberWrites() {
        var changed = fields.set("plant", "asset", "1", Map.of("class", "Prod", "note", "Loud", "replaces", "2"), "test");
        assertEquals(3, changed.size());
        Map<String, String> view = shown("asset", "1");
        assertEquals(List.of("class", "note", "replaces"), List.copyOf(view.keySet()), "builder and retired fields stay hidden");
        assertEquals("Line North", view.get("replaces"));
        assertEquals("Loud", view.get("note"));
        assertEquals("Production", view.get("class"), "a synonym is stored as its concept and shown by label");
        assertEquals(3, fields.history("plant", "asset", "1").size());
        assertEquals(1, published.size(), "one event per write");
        assertTrue(fields.set("plant", "asset", "1", Map.of("note", "Loud"), "test").isEmpty(), "an equal value changes nothing");
        assertEquals(1, published.size());
    }

    @Test
    @DisplayName("Objects of another tenant are neither readable nor a valid target, and builder fields are closed to members")
    void refusals() {
        assertThrows(ObjectNotFoundException.class, () -> fields.view("plant", "asset", "3"));
        assertThrows(FieldValueException.class, () -> fields.set("plant", "asset", "1", Map.of("replaces", "3"), "test"));
        assertThrows(AccessDeniedException.class, () -> fields.set("plant", "asset", "1", Map.of("budget", "10"), "test"));
        assertThrows(FieldValueException.class, () -> fields.set("plant", "asset", "1", Map.of("old", "x"), "test"),
                "a retired field takes no values");
        Map<String, String> problems = fields.check("plant", "asset", "1", Map.of("class", "Spaceships", "budget", "1"));
        assertEquals(Set.of("class", "budget"), problems.keySet());
        assertTrue(repos.values.isEmpty());
    }

    @Test
    @DisplayName("A builder of the workspace reads and writes builder fields")
    void builderFields() {
        test.db.builder(workspace, "clerk");
        fields.set("plant", "asset", "1", Map.of("budget", "1'500.00"), "test");
        assertEquals("1500", shown("asset", "1").get("budget"));
    }

    @Test
    @DisplayName("A subtype shares the fields of its super type: a machine shows what was set on the asset")
    void inherited() {
        fields.set("plant", "asset", "1", Map.of("note", "Shared"), "test");
        assertEquals("Shared", shown("machine", "1").get("note"));
        assertEquals("machine", fields.view("plant", "asset", "1").type(), "the object is read as its most specific type");
    }
}

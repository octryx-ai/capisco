package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Record fields in the draft and at publish: stable keys, retiring instead of removing, compatible kinds. */
class OntologyFieldsModelTest {

    static final Provenance OK = Provenance.manual("root", "t0");

    static ObjectField field(String key, String label, FieldKind kind, String taxonomy, String target) {
        return new ObjectField(key, label, kind, taxonomy, target, false, null, null, false, null);
    }

    static ObjectType type(String key, ObjectField... fields) {
        return new ObjectType(key, key, key + "s", "box", key + "s", "src", key + "s", "id", "name", null, List.of(),
                SuggestionStatus.ACCEPTED, OK, false, List.of()).withFields(List.of(fields), null);
    }

    static final Taxonomy PRIORITY = new Taxonomy("priority", "Priority", null,
            List.of(new Concept("p1", "Critical", List.of(), null, null)), null, SuggestionStatus.ACCEPTED, OK);

    @Test
    @DisplayName("A field the editor sends without its flags is read by the HTTP mapper, flags off")
    void readsWithoutFlags() {
        var mapper = tools.jackson.databind.json.JsonMapper.builder().build();
        ObjectField f = mapper.readValue("{\"label\":\"Escalated\",\"kind\":\"FLAG\"}", ObjectField.class);
        assertFalse(f.required());
        assertFalse(f.retired());
        assertEquals(FieldAudience.MEMBERS, f.editors());
    }

    @Test
    @DisplayName("A known field keeps its key, a dropped one is retired, a new one gets a key from its label")
    void edits() {
        List<ObjectField> stored = List.of(field("asset", "Asset", FieldKind.OBJECT, null, "ci"),
                field("note", "Note", FieldKind.TEXT, null, null));
        List<ObjectField> wanted = List.of(field("asset", "Affected asset", FieldKind.OBJECT, null, "ci"),
                field(null, "Due date", FieldKind.DATE, null, null), field(null, "Asset", FieldKind.TEXT, null, null));
        List<ObjectField> out = OntologyFieldEdits.apply(stored, wanted);
        assertEquals(List.of("asset", "note", "due_date", "asset_2"), out.stream().map(ObjectField::key).toList());
        assertEquals("Affected asset", out.get(0).label());
        assertTrue(out.get(1).retired(), "a dropped field keeps its values as a retired field");
        assertFalse(out.get(0).retired());
    }

    @Test
    @DisplayName("Publishing needs a taxonomy for a choice, a type for an object field and no duplicate along is-a")
    void references() {
        ObjectType ticket = type("ticket", field("priority", "Priority", FieldKind.CHOICE, "missing", null),
                field("ci", "Asset", FieldKind.OBJECT, null, "nowhere"), field("note", "Note", FieldKind.TEXT, null, null));
        ObjectType incident = type("incident", field("note", "Note", FieldKind.TEXT, null, null));
        OntologyModel model = new OntologyModel(List.of(ticket, incident), List.of(), List.of(), List.of(PRIORITY),
                List.of(new Specialization("incident_is_ticket", "incident", "ticket", SuggestionStatus.ACCEPTED, OK)));
        List<String> problems = OntologyFieldValidation.problems(model, OntologyModel.empty());
        assertEquals(3, problems.size(), problems.toString());
        assertTrue(problems.get(0).contains("taxonomy"));
        assertTrue(problems.get(1).contains("target type"));
        assertTrue(problems.get(2).contains("'note' of 'incident'"));
    }

    @Test
    @DisplayName("A published field keeps its kind and target; changing them asks for a new field")
    void compatible() {
        OntologyModel published = new OntologyModel(List.of(type("ticket", field("priority", "Priority", FieldKind.CHOICE,
                "priority", null))), List.of(), List.of(), List.of(PRIORITY), List.of());
        OntologyModel changed = published.withTypes(List.of(type("ticket", field("priority", "Priority", FieldKind.TEXT, null, null))));
        List<String> problems = OntologyFieldValidation.problems(changed, published);
        assertEquals(1, problems.size());
        assertTrue(problems.get(0).contains("retire it"), problems.get(0));
        assertTrue(OntologyFieldValidation.problems(published, published).isEmpty());
    }
}

package ai.octryx.capisco.ontology.fields;

import ai.octryx.capisco.ontology.model.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class FieldValuesTest {

    static final Taxonomy PRIORITY = new Taxonomy("priority", "Priority", null, List.of(
            new Concept("p1", "Critical", List.of("urgent"), null, null), new Concept("p2", "High", List.of(), null, null)),
            null, SuggestionStatus.ACCEPTED, null);

    final FieldValues.Lookups lookups = new FieldValues.Lookups() {
        @Override public Optional<Taxonomy> taxonomy(String key) { return "priority".equals(key) ? Optional.of(PRIORITY) : Optional.empty(); }
        @Override public boolean objectExists(String type, String id) { return "asset".equals(type) && "7".equals(id); }
        @Override public boolean userExists(String username) { return "ann".equals(username); }
    };

    static ObjectField field(String key, FieldKind kind, boolean required) {
        return new ObjectField(key, key.toUpperCase(), kind, kind == FieldKind.CHOICE ? "priority" : null,
                kind == FieldKind.OBJECT ? "asset" : null, required, null, null, false, null);
    }

    FieldValues.Canonical check(FieldKind kind, Object raw) {
        return FieldValues.canonical(field("f", kind, false), raw, lookups);
    }

    @Test
    @DisplayName("Each kind stores one canonical form")
    void canonicalForms() {
        assertEquals("12.5", check(FieldKind.NUMBER, "12.50").text());
        assertEquals(new BigDecimal("1200"), check(FieldKind.NUMBER, "1'200").number());
        assertEquals("2026-12-07", check(FieldKind.DATE, "2026-12-07T10:00:00Z").text());
        assertEquals("true", check(FieldKind.FLAG, "Yes").text());
        assertEquals("p1", check(FieldKind.CHOICE, " URGENT ").text(), "a synonym names the concept");
        assertEquals("p2", check(FieldKind.CHOICE, "p2").text());
        assertEquals("7", check(FieldKind.OBJECT, 7).text());
        assertEquals("ann", check(FieldKind.USER, "ann").text());
        assertTrue(check(FieldKind.TEXT, "  ").empty());
    }

    @Test
    @DisplayName("Wrong values are refused with the field named, and a required field cannot be emptied")
    void refused() {
        assertThrows(FieldValueException.class, () -> check(FieldKind.NUMBER, "twelve"));
        assertThrows(FieldValueException.class, () -> check(FieldKind.DATE, "07.12.2026"));
        assertThrows(FieldValueException.class, () -> check(FieldKind.FLAG, "maybe"));
        assertThrows(FieldValueException.class, () -> check(FieldKind.CHOICE, "Low"));
        assertThrows(FieldValueException.class, () -> check(FieldKind.OBJECT, "8"), "an object the reader cannot see");
        assertThrows(FieldValueException.class, () -> check(FieldKind.USER, "bob"));
        assertThrows(FieldValueException.class, () -> check(FieldKind.TEXT, "x".repeat(4001)));
        var e = assertThrows(FieldValueException.class, () -> FieldValues.canonical(field("due", FieldKind.DATE, true), "", lookups));
        assertEquals("due", e.field());
    }
}

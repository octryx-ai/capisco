package ai.octryx.capisco.ontology.fields;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.ontology.model.FieldKind;
import ai.octryx.capisco.ontology.model.ObjectField;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ObjectFieldStoreTest {

    final MemoryFieldRepos repos = new MemoryFieldRepos();
    final List<String> audited = new ArrayList<>();
    final AuditTrailService audit = new AuditTrailService(null, null) {
        @Override public void record(String action, String entityType, String entityId, String details) {
            audited.add(action + " " + entityId + " " + details);
        }
    };
    final ObjectFieldStore store = new ObjectFieldStore(repos.values(), repos.changes(), audit,
            Clock.fixed(Instant.parse("2026-12-07T10:00:00Z"), ZoneOffset.UTC));
    final ObjectField note = new ObjectField("note", "Note", FieldKind.TEXT, null, null, false, null, null, false, null);

    List<ObjectFieldStore.Changed> write(String value) {
        FieldValues.Canonical c = value == null ? FieldValues.Canonical.EMPTY : new FieldValues.Canonical(value, null, null);
        return store.write(1L, "42", List.of(new ObjectFieldStore.Target(note, "ticket", c)), "ann", "workflow 9");
    }

    @Test
    @DisplayName("Changes are stored with their history and audit; equal values do nothing; an empty value removes the row")
    void lifecycle() {
        assertEquals(1, write("First").size());
        assertEquals(1, write("Second").size());
        assertTrue(write("Second").isEmpty());
        assertEquals("Second", store.values(1L, List.of("ticket"), "42").get("note").getTextValue());
        assertEquals(1, write(null).size());
        assertTrue(repos.values.isEmpty());
        var history = store.history(1L, List.of("ticket"), "42");
        assertEquals(3, history.size());
        assertEquals("Second", history.get(0).getOldValue());
        assertNull(history.get(0).getNewValue());
        assertEquals("workflow 9", history.get(0).getSource());
        assertEquals("FIELD_CHANGE ticket/42 note: First -> Second (workflow 9)", audited.get(1));
    }
}

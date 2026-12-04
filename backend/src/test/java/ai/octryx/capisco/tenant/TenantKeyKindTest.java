package ai.octryx.capisco.tenant;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Reading a stored key kind: nothing is the data id, a property kind keeps its
 * property key - and everything else is unreadable, never silently the data id.
 */
class TenantKeyKindTest {

    @Test
    @DisplayName("Nothing stored, DATA_ID and NO_TENANT are the data id")
    void theDataId() {
        assertSame(TenantKeyKind.DATA_ID, TenantKeyKind.from(null, null));
        assertSame(TenantKeyKind.DATA_ID, TenantKeyKind.from(" ", "partner_id"));
        assertSame(TenantKeyKind.DATA_ID, TenantKeyKind.from("DATA_ID", null));
        assertSame(TenantKeyKind.DATA_ID, TenantKeyKind.from("data_id", null));
        assertSame(TenantKeyKind.DATA_ID, TenantKeyKind.from("NO_TENANT", null));
    }

    @Test
    @DisplayName("PROPERTY with a key names that property")
    void aProperty() {
        TenantKeyKind kind = TenantKeyKind.from("PROPERTY", " partner_id ");
        assertTrue(kind.isProperty());
        assertEquals("partner_id", kind.propertyKey());
        assertEquals(TenantKeyKind.property("partner_id"), kind);
        assertEquals("PROPERTY", kind.name());
    }

    @Test
    @DisplayName("An unreadable kind is UNREADABLE - not the data id")
    void unreadableIsNotTheDataId() {
        assertSame(TenantKeyKind.UNREADABLE, TenantKeyKind.from("PROPERTY", null));
        assertSame(TenantKeyKind.UNREADABLE, TenantKeyKind.from("PROPERTY", "Not A Key"));
        assertSame(TenantKeyKind.UNREADABLE, TenantKeyKind.from("SOMETHING_ELSE", null));
    }

    @Test
    @DisplayName("The save-time check refuses what would be read as unreadable or names no property")
    void theCheck() {
        assertDoesNotThrow(() -> TenantKeyKind.check("", null, key -> false));
        assertDoesNotThrow(() -> TenantKeyKind.check("NO_TENANT", null, key -> false));
        assertDoesNotThrow(() -> TenantKeyKind.check("PROPERTY", "partner_id", "partner_id"::equals));
        assertDoesNotThrow(() -> TenantKeyKind.check("PROPERTY", "partner_id", null));

        assertThrows(IllegalArgumentException.class, () -> TenantKeyKind.check("PROPERTY", "", key -> true));
        assertThrows(IllegalArgumentException.class,
                () -> TenantKeyKind.check("PROPERTY", "partner_id", key -> false));
        assertThrows(IllegalArgumentException.class, () -> TenantKeyKind.check("SOMETHING_ELSE", null, null));
    }
}

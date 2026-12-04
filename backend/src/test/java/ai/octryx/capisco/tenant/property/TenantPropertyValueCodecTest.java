package ai.octryx.capisco.tenant.property;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** How a stored tenant property value is read and written. */
@DisplayName("tenant property values")
class TenantPropertyValueCodecTest {

    @Test
    @DisplayName("empty text is the empty state, not a missing value")
    void emptySingle() {
        assertEquals(TenantPropertyValueCodec.State.EMPTY, TenantPropertyValueCodec.read("", "one").state());
        assertEquals("", TenantPropertyValueCodec.normalise("", "one"));
    }

    @Test
    @DisplayName("text keeps its spelling - 036 stays 036")
    void textStaysText() {
        TenantPropertyValueCodec.Value value = TenantPropertyValueCodec.read("036", "one");
        assertEquals(TenantPropertyValueCodec.State.SET, value.state());
        assertEquals("036", value.single());
    }

    @Test
    @DisplayName("a list is a JSON array of strings, kept in order")
    void list() {
        TenantPropertyValueCodec.Value value = TenantPropertyValueCodec.read("[\"840\",\"124\"]", "many");
        assertEquals(List.of("840", "124"), value.several());
    }

    @Test
    @DisplayName("an empty list and blank text are both the empty state, stored as []")
    void emptyList() {
        assertEquals(TenantPropertyValueCodec.State.EMPTY, TenantPropertyValueCodec.read("[]", "many").state());
        assertEquals(TenantPropertyValueCodec.State.EMPTY, TenantPropertyValueCodec.read("", "many").state());
        assertEquals("[]", TenantPropertyValueCodec.normalise("", "many"));
    }

    @Test
    @DisplayName("a list value that is not an array of non-blank strings is refused")
    void malformedList() {
        assertThrows(IllegalArgumentException.class, () -> TenantPropertyValueCodec.normalise("840 124", "many"));
        assertThrows(IllegalArgumentException.class, () -> TenantPropertyValueCodec.normalise("[840]", "many"));
        assertThrows(IllegalArgumentException.class, () -> TenantPropertyValueCodec.normalise("[\"\"]", "many"));
        assertThrows(IllegalArgumentException.class, () -> TenantPropertyValueCodec.normalise("{\"a\":1}", "many"));
    }

    @Test
    @DisplayName("writeList produces what read reads back")
    void roundTrip() {
        String stored = TenantPropertyValueCodec.writeList(List.of("ACME", "ACME_RETAIL"));
        assertEquals(List.of("ACME", "ACME_RETAIL"), TenantPropertyValueCodec.read(stored, "many").several());
    }

    @Test
    @DisplayName("keys are lower snake case, starting with a letter")
    void keys() {
        assertTrue(TenantPropertyValueCodec.KEY.matcher("reference_currency").matches());
        assertFalse(TenantPropertyValueCodec.KEY.matcher("Reference currency").matches());
        assertFalse(TenantPropertyValueCodec.KEY.matcher("1st").matches());
        assertFalse(TenantPropertyValueCodec.KEY.matcher("").matches());
    }
}

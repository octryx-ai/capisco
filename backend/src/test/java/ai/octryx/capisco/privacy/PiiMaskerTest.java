package ai.octryx.capisco.privacy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The masking formats: enough left to compare rows, nothing left to use the value; the same value
 * always gives the same mask, two values practically never do.
 */
class PiiMaskerTest {

    private final PiiMasker masker = PiiMasker.fromSecret("test-secret");

    private String mask(MaskType t, Object v) {
        return String.valueOf(masker.mask(t, v));
    }

    @Test
    @DisplayName("Formats keep the comparable part and end with a tag")
    void formats() {
        assertTrue(mask(MaskType.PHONE, "+44 7700 123412").matches("\\+44 \\*\\*\\* \\*\\* 12 #[a-z2-7]{4}"));
        assertTrue(mask(MaskType.PHONE, "0044 7700 123412").startsWith("+44 *** ** 12 #"));
        assertTrue(mask(MaskType.PAN, "4111111234561111").startsWith("4111 11** **** 1111 #"));
        assertTrue(mask(MaskType.EMAIL, "John.Doe@Example.com").startsWith("J***@example.com #"));
        assertTrue(mask(MaskType.IP, "192.168.10.42").startsWith("192.168.*.* #"));
        assertTrue(mask(MaskType.IP, "2001:db8:85a3::8a2e:370:7334").startsWith("2001:db8:*:* #"));
        assertTrue(mask(MaskType.NAME, "Anna van Dijk").startsWith("A. V. D. #"));
        assertTrue(mask(MaskType.ACCOUNT, "DE89 3704 0044 0532 0130 00").startsWith("DE89 **** 3000 #"));
        assertTrue(mask(MaskType.ACCOUNT, "123456789").startsWith("**** 6789 #"));
        assertTrue(mask(MaskType.ADDRESS, "Main Street 12").startsWith("M*** #"));
        assertTrue(mask(MaskType.PARTIAL, "dk_9f8e7d6c5b4a").startsWith("dk****4a #"));
        assertTrue(mask(MaskType.FULL, "anything at all").matches("\\*\\*\\* #[a-z2-7]{4}"));
    }

    @Test
    @DisplayName("Nothing of the value survives beyond the declared part")
    void noRawValue() {
        String pan = "4111111234561111";
        String masked = mask(MaskType.PAN, pan);
        assertFalse(masked.replace(" ", "").contains("123456"));
        assertFalse(mask(MaskType.EMAIL, "john.doe@example.com").contains("john.doe"));
        assertFalse(mask(MaskType.PHONE, "+44 7700 123412").contains("1234"));
        // a value that does not fit its type falls back to a partial mask, never to the raw text
        assertFalse(mask(MaskType.PAN, "not a card").contains("not a card"));
        assertFalse(mask(MaskType.EMAIL, "no-at-sign-here").contains("no-at-sign-here"));
    }

    @Test
    @DisplayName("Same value, same mask - also across columns and spellings; different values, different tags")
    void deterministic() {
        assertEquals(mask(MaskType.PAN, "4111111234561111"), mask(MaskType.PAN, "4111 1112 3456 1111"));
        assertEquals(masker.tag("john@example.com"), masker.tag("JOHN@example.com"));
        assertNotEquals(mask(MaskType.PAN, "4111111111111111"), mask(MaskType.PAN, "4111112222221111"));
        // another server key gives other tags: the tag cannot be recomputed outside the server
        assertNotEquals(masker.tag("john@example.com"), PiiMasker.fromSecret("other").tag("john@example.com"));
    }

    @Test
    @DisplayName("null and empty stay, a mask is not masked again, numbers are masked too")
    void edges() {
        assertNull(masker.mask(MaskType.PHONE, null));
        assertEquals("", masker.mask(MaskType.PHONE, ""));
        String once = mask(MaskType.EMAIL, "john@example.com");
        assertEquals(once, masker.mask(MaskType.EMAIL, once));
        assertTrue(PiiMasker.isMasked(once));
        assertTrue(mask(MaskType.PAN, 4111111234561111L).startsWith("4111 11** **** 1111 #"));
        assertFalse(PiiMasker.isMasked("plain text"));
    }
}

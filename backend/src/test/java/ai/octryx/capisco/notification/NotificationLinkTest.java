package ai.octryx.capisco.notification;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A notification may only point back into the application; an absolute URL in the bell would be phishing.
 * Every form browsers read as "leave this origin" is listed so loosening one turns red.
 */
class NotificationLinkTest {

    @Test
    @DisplayName("A path inside the application is what is accepted")
    void aRelativePathIsAccepted() {
        assertTrue(NotificationLink.isValid("/workflows/approvals"));
        assertTrue(NotificationLink.isValid("/tickets/1042?tab=history"));
        assertTrue(NotificationLink.isValid("/"), "the start page is a place too");
        assertEquals("/tickets/1042", NotificationLink.require("  /tickets/1042  "),
                "surrounding whitespace is trimmed, not refused");
    }

    @Test
    @DisplayName("A scheme is refused - that is the whole point of the check")
    void aSchemeIsRefused() {
        assertFalse(NotificationLink.isValid("https://example.invalid/login"));
        assertFalse(NotificationLink.isValid("http://example.invalid"));
        // Not only the well-known ones: anything with a scheme leaves the page.
        assertFalse(NotificationLink.isValid("javascript://example.invalid"));
    }

    @Test
    @DisplayName("A protocol-relative URL is refused, in both spellings")
    void aProtocolRelativeUrlIsRefused() {
        assertFalse(NotificationLink.isValid("//example.invalid/login"),
                "two slashes hand the browser a host, not a path");
        // The backslash form matters as much as the slash form: browsers read
        // /\host the way they read //host, and a rule that only knows the slash
        // lets exactly the case through that it exists for.
        assertFalse(NotificationLink.isValid("/\\example.invalid/login"));
    }

    @Test
    @DisplayName("A path without the leading slash is refused")
    void aPathWithoutTheLeadingSlashIsRefused() {
        assertFalse(NotificationLink.isValid("workflows/approvals"),
                "relative to what? whatever page happens to be open");
        assertFalse(NotificationLink.isValid("example.invalid/login"));
    }

    @Test
    @DisplayName("Nothing at all is refused - a notification without a link is a log line")
    void anAbsentLinkIsRefused() {
        assertFalse(NotificationLink.isValid(null));
        assertFalse(NotificationLink.isValid(""));
        assertFalse(NotificationLink.isValid("   "));
    }

    @Test
    @DisplayName("The demanding form says what it refused")
    void theDemandingFormExplainsItself() {
        IllegalArgumentException refused = assertThrows(IllegalArgumentException.class,
                () -> NotificationLink.require("https://example.invalid"));
        assertTrue(refused.getMessage().contains("https://example.invalid"),
                "whoever wrote the link has to see which one was refused: " + refused.getMessage());
    }
}

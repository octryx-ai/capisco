package ai.octryx.capisco.i18n.translate;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A machine translation that loses or alters a placeholder would break the text at runtime - it must be refused. */
class PlaceholdersTest {

    @Test
    @DisplayName("Placeholders and HTML kept: the translation is used")
    void keptPlaceholdersPass() {
        assertTrue(Placeholders.same("{{n}} tickets for ${param.ticket_id}, <b>{name}</b>",
                "<b>{name}</b> : {{n}} tickets pour ${param.ticket_id}"));
    }

    @Test
    @DisplayName("A translated or dropped placeholder: the translation is refused")
    void changedPlaceholdersFail() {
        assertFalse(Placeholders.same("{{count}} tickets", "{{nombre}} tickets"));
        assertFalse(Placeholders.same("{{count}} tickets", "tickets"));
        assertFalse(Placeholders.same("Open <b>now</b>", "Ouvrir maintenant"));
        assertFalse(Placeholders.same("Tickets", " "));
    }
}

package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.model.EntryKind;

import java.util.Locale;

/** Reads an entry kind from its wire value ({@code in}, {@code out}, {@code note}, {@code event}) or enum name. */
public final class EntryKinds {

    private EntryKinds() {
    }

    public static EntryKind parse(String text) {
        if (text == null || text.isBlank()) {
            throw ConversationException.invalid("conversation.kind", "Kind must be in, out, note or event");
        }
        String clean = text.trim().toLowerCase(Locale.ROOT);
        for (EntryKind kind : EntryKind.values()) {
            if (kind.wire().equals(clean) || kind.name().toLowerCase(Locale.ROOT).equals(clean)) return kind;
        }
        throw ConversationException.invalid("conversation.kind", "Kind must be in, out, note or event");
    }
}

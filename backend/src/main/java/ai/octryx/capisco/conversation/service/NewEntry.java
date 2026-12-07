package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.model.EntryVisibility;

import java.util.List;

/**
 * An entry to write. A public outgoing message with a {@code channel} is queued in the outbox in the same
 * transaction; notes are always internal and never queued.
 */
public record NewEntry(EntryKind kind, EntryVisibility visibility, String authorName, String authorAddress,
                       List<String> recipients, String subject, String bodyText, String bodyHtml, String parentEntryId,
                       String channel, String externalId, String eventType) {

    public NewEntry {
        recipients = recipients == null ? List.of() : List.copyOf(recipients);
    }

    public static NewEntry note(String text) {
        return new NewEntry(EntryKind.NOTE, EntryVisibility.INTERNAL, null, null, List.of(), null, text, null, null,
                null, null, null);
    }
}

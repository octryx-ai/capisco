package ai.octryx.capisco.moduleapi.messaging;

import java.util.List;
import java.util.Optional;

/**
 * The conversation store as a module sees it. Every call runs in one transaction and stays within the tenant and
 * workspace of the account it is made for.
 */
public interface ConversationGateway {

    /**
     * Appends a received message: to the conversation of a known external reference (right to left), else of the
     * given conversation reference, else to a new conversation in the account's workspace.
     */
    AppendResult appendInbound(InboundEntry entry);

    /** The public reference a given one resolves to after merges; empty when unknown. */
    Optional<String> resolveReference(long accountId, String reference);

    /** The public entries of a conversation, oldest first, as quoted history for an outgoing message. */
    List<PublicEntry> publicHistory(long accountId, String reference);

    /** A public entry: never an internal note, internal message or event. */
    record PublicEntry(String entryId, String externalId, String kind, String author, String subject, String bodyText) {
    }
}

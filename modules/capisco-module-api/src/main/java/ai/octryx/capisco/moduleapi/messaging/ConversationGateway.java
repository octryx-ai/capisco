package ai.octryx.capisco.moduleapi.messaging;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * The conversation store as a module sees it. Every call runs in one transaction and stays within the tenant and
 * workspace of the account (or, for sending, the workspace) it is made for.
 */
public interface ConversationGateway {

    /**
     * Appends a received message as its {@link InboundEntry#placement()} says; files are stored under the entry's
     * access rules. Threading tries known external references right to left, then the conversation reference.
     */
    AppendResult appendInbound(InboundEntry entry);

    /** The public reference a given one resolves to after merges; empty when unknown. */
    Optional<String> resolveReference(long accountId, String reference);

    /** The public entries of a conversation, oldest first, as quoted history for an outgoing message. */
    List<PublicEntry> publicHistory(long accountId, String reference);

    /** The conversations in the account's scope holding an entry with this external id; usually one. */
    default List<String> locate(long accountId, String channel, String externalId) {
        throw new UnsupportedOperationException("locate");
    }

    /** The participant addresses of a conversation in the account's scope, lower case. */
    default List<String> participants(long accountId, String reference) {
        throw new UnsupportedOperationException("participants");
    }

    /** Writes an internal system event, e.g. a delivery report; never visible to external participants. */
    default void recordEvent(long accountId, String reference, String eventType, String text) {
        throw new UnsupportedOperationException("recordEvent");
    }

    /** Context to answer a conversation of the given workspace; empty when it is not in that workspace. */
    default Optional<ReplyContext> replyContext(long workspaceId, String reference) {
        throw new UnsupportedOperationException("replyContext");
    }

    /** Writes a sent public message and queues it in the outbox, in one transaction. */
    default OutboundEntry.Sent appendOutbound(OutboundEntry entry) {
        throw new UnsupportedOperationException("appendOutbound");
    }

    /**
     * Sets the delivery status of a sent entry of the workspace, e.g. BOUNCED after a delivery report, and writes
     * {@code eventText} as an internal event. False when no sent entry with this id is in the workspace.
     */
    default boolean updateDelivery(long workspaceId, String entryId, String status, String eventText) {
        throw new UnsupportedOperationException("updateDelivery");
    }

    /** A file attached to an entry of a conversation in the workspace; empty when elsewhere or not servable. */
    default Optional<FileContent> attachment(long workspaceId, String fileId) {
        throw new UnsupportedOperationException("attachment");
    }

    /**
     * The fields of the record (ontology object) the conversation is about, as the signed-in caller may read them, for
     * placeholders such as {@code record.priority}. Empty when the conversation has no record, it is not in the
     * workspace, or the caller may not read it; a host without record fields returns empty too.
     */
    default Map<String, String> recordFields(long workspaceId, String reference) {
        return Map.of();
    }

    /** A public entry: never an internal note, internal message or event. */
    record PublicEntry(String entryId, String externalId, String kind, String author, String subject, String bodyText) {
    }
}

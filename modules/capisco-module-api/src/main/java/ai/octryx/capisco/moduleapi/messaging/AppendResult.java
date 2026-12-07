package ai.octryx.capisco.moduleapi.messaging;

/**
 * Where the host put a received message. {@code duplicate} is true when an entry with the same external id was
 * already stored in that conversation, so nothing new was written.
 */
public record AppendResult(String conversationReference, String entryId, boolean createdConversation,
                           boolean duplicate) {
}

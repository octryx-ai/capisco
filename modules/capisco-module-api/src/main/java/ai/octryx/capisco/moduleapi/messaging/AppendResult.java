package ai.octryx.capisco.moduleapi.messaging;

import java.util.List;

/**
 * Where the host put a received message. {@code duplicate} is true when an entry with the same external id was
 * already stored in that conversation, so nothing new was written; {@code attachmentIds} are the stored files.
 */
public record AppendResult(String conversationReference, String entryId, boolean createdConversation,
                           boolean duplicate, List<String> attachmentIds) {

    public AppendResult {
        attachmentIds = attachmentIds == null ? List.of() : List.copyOf(attachmentIds);
    }

    public AppendResult(String conversationReference, String entryId, boolean createdConversation, boolean duplicate) {
        this(conversationReference, entryId, createdConversation, duplicate, List.of());
    }
}

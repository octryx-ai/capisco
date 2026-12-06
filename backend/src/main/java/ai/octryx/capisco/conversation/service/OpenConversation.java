package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.access.ConversationAccess;
import ai.octryx.capisco.conversation.model.Conversation;
import ai.octryx.capisco.conversation.model.ConversationParticipant;

import java.util.List;

/** A conversation as one viewer may see it: the row, how far they reach, and its participants. */
public record OpenConversation(Conversation conversation, ConversationAccess access,
                               List<ConversationParticipant> participants) {

    public boolean full() {
        return access == ConversationAccess.FULL;
    }
}

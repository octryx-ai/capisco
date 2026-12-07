package ai.octryx.capisco.moduleapi.messaging;

import java.util.List;

/**
 * What a module needs to answer in a conversation: its current reference after merges, tenant, subject, external
 * participants and public history (oldest first). Internal entries are never part of it.
 */
public record ReplyContext(String conversationReference, Long tenantId, long workspaceId, String subject,
                           List<String> externalParticipants, List<ConversationGateway.PublicEntry> history) {

    public ReplyContext {
        externalParticipants = externalParticipants == null ? List.of() : List.copyOf(externalParticipants);
        history = history == null ? List.of() : List.copyOf(history);
    }
}

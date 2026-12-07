package ai.octryx.capisco.conversation.service;

import java.util.List;

/**
 * What a new conversation starts with. {@code recordKind} is {@code OBJECT} (ontology object) or {@code ROW}
 * (dataset row); the participants are optional.
 */
public record NewConversation(Long workspaceId, Long tenantId, String subject, String recordKind, String recordType,
                              String recordKey, String channel, List<NewParticipant> participants) {

    public NewConversation {
        participants = participants == null ? List.of() : List.copyOf(participants);
    }
}

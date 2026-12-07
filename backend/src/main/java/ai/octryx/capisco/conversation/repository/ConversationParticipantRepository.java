package ai.octryx.capisco.conversation.repository;

import ai.octryx.capisco.conversation.model.ConversationParticipant;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ConversationParticipantRepository extends JpaRepository<ConversationParticipant, Long> {

    List<ConversationParticipant> findByConversationIdOrderByIdAsc(Long conversationId);

    Optional<ConversationParticipant> findByConversationIdAndAddress(Long conversationId, String address);
}

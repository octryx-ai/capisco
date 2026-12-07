package ai.octryx.capisco.conversation.repository;

import ai.octryx.capisco.conversation.model.ConversationWatcher;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ConversationWatcherRepository extends JpaRepository<ConversationWatcher, Long> {

    List<ConversationWatcher> findByConversationIdOrderByIdAsc(Long conversationId);

    Optional<ConversationWatcher> findByConversationIdAndUsername(Long conversationId, String username);
}

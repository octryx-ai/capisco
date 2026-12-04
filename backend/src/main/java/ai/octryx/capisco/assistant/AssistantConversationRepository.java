package ai.octryx.capisco.assistant;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.List;

public interface AssistantConversationRepository extends JpaRepository<AssistantConversation,String> {
    List<AssistantConversation> findTop50ByOwnerAndScopeAndExpiresAtAfterOrderByCreatedAtDesc(String owner, String scope, Instant now);
    @Transactional
    long deleteByExpiresAtBefore(Instant now);
}

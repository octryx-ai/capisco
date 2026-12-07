package ai.octryx.capisco.conversation.repository;

import ai.octryx.capisco.conversation.model.AliasKind;
import ai.octryx.capisco.conversation.model.ConversationAlias;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ConversationAliasRepository extends JpaRepository<ConversationAlias, Long> {

    Optional<ConversationAlias> findFirstByReferenceAndKindOrderByIdDesc(String reference, AliasKind kind);

    List<ConversationAlias> findByConversationIdAndKind(Long conversationId, AliasKind kind);

    List<ConversationAlias> findByConversationIdOrSourceConversationIdOrderByIdAsc(Long conversationId,
                                                                                 Long sourceConversationId);
}

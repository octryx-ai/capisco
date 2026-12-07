package ai.octryx.capisco.conversation.repository;

import ai.octryx.capisco.conversation.model.Conversation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ConversationRepository extends JpaRepository<Conversation, Long> {

    Optional<Conversation> findByPublicRef(String publicRef);

    boolean existsByPublicRef(String publicRef);

    List<Conversation> findByRecordKindAndRecordTypeAndRecordKeyOrderByCreatedAtDesc(String recordKind,
                                                                                    String recordType,
                                                                                    String recordKey);
}

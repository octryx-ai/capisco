package ai.octryx.capisco.conversation.repository;

import ai.octryx.capisco.conversation.model.ConversationEntry;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ConversationEntryRepository extends JpaRepository<ConversationEntry, Long> {

    List<ConversationEntry> findByConversationIdOrderByCreatedAtAscIdAsc(Long conversationId);

    Optional<ConversationEntry> findByEntryUid(String entryUid);

    List<ConversationEntry> findByEntryUidIn(Collection<String> entryUids);

    List<ConversationEntry> findByChannelAndExternalId(String channel, String externalId);
}

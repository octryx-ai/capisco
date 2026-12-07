package ai.octryx.capisco.conversation.snippet;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ConversationSnippetVersionRepository extends JpaRepository<ConversationSnippetVersion, Long> {

    List<ConversationSnippetVersion> findBySnippetIdOrderByVersionDesc(Long snippetId);

    void deleteBySnippetId(Long snippetId);
}

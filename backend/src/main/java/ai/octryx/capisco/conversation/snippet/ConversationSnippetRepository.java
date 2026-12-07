package ai.octryx.capisco.conversation.snippet;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ConversationSnippetRepository extends JpaRepository<ConversationSnippet, Long> {

    List<ConversationSnippet> findByWorkspaceIdOrderByNameAsc(Long workspaceId);
}

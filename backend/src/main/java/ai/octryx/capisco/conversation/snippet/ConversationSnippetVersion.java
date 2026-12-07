package ai.octryx.capisco.conversation.snippet;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** An earlier text of a snippet, kept on every save. */
@Entity
@Table(name = "conversation_snippet_version")
@Getter
@Setter
public class ConversationSnippetVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "snippet_id", nullable = false)
    private Long snippetId;

    @Column(name = "version", nullable = false)
    private int version;

    @Column(name = "name", nullable = false, length = 120)
    private String name;

    @Column(name = "body", nullable = false, columnDefinition = "text")
    private String body;

    @Column(name = "saved_by", length = 100)
    private String savedBy;

    @Column(name = "saved_at", nullable = false)
    private Instant savedAt;
}

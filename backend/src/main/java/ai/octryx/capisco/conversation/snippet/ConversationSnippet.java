package ai.octryx.capisco.conversation.snippet;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * A reusable text for answers and notes: the team's in one workspace, or one person's own. Placeholders are filled
 * from the conversation when it is inserted; every save keeps the earlier text as a version.
 */
@Entity
@Table(name = "conversation_snippet")
@Getter
@Setter
public class ConversationSnippet {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "workspace_id", nullable = false)
    private Long workspaceId;

    /** The person a private snippet belongs to; null for a team snippet. */
    @Column(name = "owner", length = 100)
    private String owner;

    @Column(name = "name", nullable = false, length = 120)
    private String name;

    @Column(name = "language", length = 10)
    private String language;

    @Column(name = "body", nullable = false, columnDefinition = "text")
    private String body;

    /** Names of values asked when inserting, separated by commas, used as {{prompt.name}}. */
    @Column(name = "prompts", length = 500)
    private String prompts;

    @Column(name = "version", nullable = false)
    private int version;

    @Column(name = "updated_by", length = 100)
    private String updatedBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}

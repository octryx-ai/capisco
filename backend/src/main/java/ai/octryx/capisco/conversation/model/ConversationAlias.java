package ai.octryx.capisco.conversation.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** An old public reference and where it leads now, written by merge and split. */
@Entity
@Table(name = "conversation_alias", indexes = @Index(name = "idx_conversation_alias_ref", columnList = "reference"))
@Getter
@Setter
public class ConversationAlias {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "reference", nullable = false, length = 40)
    private String reference;

    @Column(name = "conversation_id", nullable = false)
    private Long conversationId;

    @Enumerated(EnumType.STRING)
    @Column(name = "kind", nullable = false, length = 20)
    private AliasKind kind;

    @Column(name = "source_conversation_id", nullable = false)
    private Long sourceConversationId;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}

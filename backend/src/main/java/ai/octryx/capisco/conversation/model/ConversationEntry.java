package ai.octryx.capisco.conversation.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * One message, note or event. Its {@code entryUid} never changes, also when a merge or split moves it to another
 * conversation; content is never edited after writing, only the delivery status of an outgoing message follows the
 * outbox.
 */
@Entity
@Table(name = "conversation_entry",
        uniqueConstraints = @UniqueConstraint(name = "uk_conversation_entry_uid", columnNames = "entry_uid"),
        indexes = {
                @Index(name = "idx_conversation_entry_conv", columnList = "conversation_id,created_at"),
                @Index(name = "idx_conversation_entry_external", columnList = "channel,external_id")})
@Getter
@Setter
public class ConversationEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "entry_uid", nullable = false, length = 40, updatable = false)
    private String entryUid;

    @Column(name = "conversation_id", nullable = false)
    private Long conversationId;

    @Enumerated(EnumType.STRING)
    @Column(name = "kind", nullable = false, length = 20, updatable = false)
    private EntryKind kind;

    @Enumerated(EnumType.STRING)
    @Column(name = "visibility", nullable = false, length = 20, updatable = false)
    private EntryVisibility visibility;

    @Column(name = "author_name", length = 200, updatable = false)
    private String authorName;

    @Column(name = "author_address", length = 320, updatable = false)
    private String authorAddress;

    @Column(name = "author_username", length = 100, updatable = false)
    private String authorUsername;

    /** JSON array of addresses. */
    @Column(name = "recipients", columnDefinition = "TEXT", updatable = false)
    private String recipients;

    @Column(name = "subject", length = 500, updatable = false)
    private String subject;

    @Column(name = "body_text", columnDefinition = "TEXT", updatable = false)
    private String bodyText;

    /** Already sanitised when stored. */
    @Column(name = "body_html", columnDefinition = "TEXT", updatable = false)
    private String bodyHtml;

    @Column(name = "parent_uid", length = 40, updatable = false)
    private String parentUid;

    @Column(name = "channel", length = 60, updatable = false)
    private String channel;

    /** The channel's own id of the message, e.g. a mail Message-ID. */
    @Column(name = "external_id", length = 500, updatable = false)
    private String externalId;

    @Column(name = "event_type", length = 60, updatable = false)
    private String eventType;

    @Column(name = "delivery_status", length = 20)
    private String deliveryStatus;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}

package ai.octryx.capisco.conversation.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * A user who wants to hear about new entries of a conversation, optionally through the page they read it on. What
 * they hear is checked against what they may read at the moment of the entry, never at the moment they subscribed.
 */
@Entity
@Table(name = "conversation_watcher",
        uniqueConstraints = @UniqueConstraint(name = "uk_conversation_watcher", columnNames = {"conversation_id", "username"}))
@Getter
@Setter
public class ConversationWatcher {

    /** What a watcher hears about: every message and note, or messages only. */
    public enum Level { ALL, MESSAGES }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "conversation_id", nullable = false)
    private Long conversationId;

    @Column(name = "username", nullable = false, length = 100)
    private String username;

    @Column(name = "page_id")
    private Long pageId;

    @Enumerated(EnumType.STRING)
    @Column(name = "level", nullable = false, length = 20)
    private Level level = Level.ALL;

    @Column(name = "added_by", length = 100)
    private String addedBy;

    @Column(name = "added_at", nullable = false)
    private Instant addedAt;
}

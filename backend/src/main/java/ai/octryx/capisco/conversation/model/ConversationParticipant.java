package ai.octryx.capisco.conversation.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** Someone taking part in a conversation, by address (stored lower case). External participants see public entries only. */
@Entity
@Table(name = "conversation_participant",
        uniqueConstraints = @UniqueConstraint(name = "uk_conversation_participant",
                columnNames = {"conversation_id", "address"}))
@Getter
@Setter
public class ConversationParticipant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "conversation_id", nullable = false)
    private Long conversationId;

    @Column(name = "address", nullable = false, length = 320)
    private String address;

    @Column(name = "display_name", length = 200)
    private String displayName;

    @Enumerated(EnumType.STRING)
    @Column(name = "role", nullable = false, length = 20)
    private ParticipantRole role;

    @Column(name = "external", nullable = false)
    private boolean external;

    @Column(name = "added_at", nullable = false)
    private Instant addedAt;
}

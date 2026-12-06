package ai.octryx.capisco.outbox;

import ai.octryx.capisco.moduleapi.channel.RecipientStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** One recipient of a queued message and what the channel last said about it; null status means not tried yet. */
@Entity
@Table(name = "outbox_recipient", indexes = @Index(name = "idx_outbox_recipient_msg", columnList = "message_id"))
@Getter
@Setter
public class OutboxRecipient {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "message_id", nullable = false)
    private Long messageId;

    @Column(name = "address", nullable = false, length = 320)
    private String address;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20)
    private RecipientStatus status;

    @Column(name = "detail", length = 1000)
    private String detail;

    @Column(name = "updated_at")
    private Instant updatedAt;

    /** Still to be sent: never tried or deferred. */
    public boolean open() {
        return status == null || status == RecipientStatus.DEFERRED;
    }
}

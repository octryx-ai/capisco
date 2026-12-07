package ai.octryx.capisco.messaging.inbound;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

/** Durable adapter state of one account, e.g. how far a mailbox was read. */
@Entity
@Table(name = "inbound_cursor",
        uniqueConstraints = @UniqueConstraint(name = "uk_inbound_cursor", columnNames = {"account_id", "cursor_key"}))
@Getter
@Setter
public class InboundCursor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "account_id", nullable = false)
    private Long accountId;

    @Column(name = "cursor_key", nullable = false, length = 120)
    private String cursorKey;

    @Column(name = "cursor_value", columnDefinition = "TEXT")
    private String cursorValue;
}

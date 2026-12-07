package ai.octryx.capisco.messaging.inbound;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * One configured account of an inbound adapter type and its runtime state; secret settings hold variable references
 * only. Only changed columns are written, so a health update never undoes a lease renewal.
 */
@Entity
@Table(name = "inbound_account")
@org.hibernate.annotations.DynamicUpdate
@Getter
@Setter
public class InboundAccount {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "adapter_type", nullable = false, length = 60)
    private String adapterType;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "tenant_id")
    private Long tenantId;

    @Column(name = "workspace_id")
    private Long workspaceId;

    @Column(name = "enabled", nullable = false)
    private boolean enabled;

    @Column(name = "settings", columnDefinition = "TEXT")
    private String settings;

    @Enumerated(EnumType.STRING)
    @Column(name = "health", nullable = false, length = 20)
    private AdapterHealth health = AdapterHealth.STOPPED;

    @Column(name = "lease_owner", length = 80)
    private String leaseOwner;

    @Column(name = "lease_until")
    private Instant leaseUntil;

    @Column(name = "next_attempt_at")
    private Instant nextAttemptAt;

    @Column(name = "consecutive_failures", nullable = false)
    private int consecutiveFailures;

    @Column(name = "last_poll_at")
    private Instant lastPollAt;

    @Column(name = "last_success_at")
    private Instant lastSuccessAt;

    @Column(name = "last_error", length = 1000)
    private String lastError;

    @Column(name = "received_total", nullable = false)
    private long receivedTotal;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt;
}

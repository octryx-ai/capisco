package ai.octryx.capisco.workflow.extension;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** A workflow started by a trigger type, optionally only for one inbound account. */
@Entity
@Table(name = "workflow_trigger_subscription",
        indexes = @Index(name = "idx_trigger_subscription_type", columnList = "trigger_type"))
@Getter
@Setter
public class TriggerSubscription {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "trigger_type", nullable = false, length = 100)
    private String triggerType;

    @Column(name = "workflow_id", nullable = false)
    private Long workflowId;

    @Column(name = "account_id")
    private Long accountId;

    @Column(name = "enabled", nullable = false)
    private boolean enabled = true;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}

package ai.octryx.capisco.workflow.extension;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** A trigger already fired with this idempotency key; a repeat starts nothing. */
@Entity
@Table(name = "workflow_trigger_delivery",
        uniqueConstraints = @UniqueConstraint(name = "uk_trigger_delivery",
                columnNames = {"trigger_type", "idempotency_key"}))
@Getter
@Setter
public class TriggerDelivery {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "trigger_type", nullable = false, length = 100)
    private String triggerType;

    @Column(name = "idempotency_key", nullable = false, length = 200)
    private String idempotencyKey;

    @Column(name = "started_runs", nullable = false)
    private int startedRuns;

    @Column(name = "fired_at", nullable = false)
    private Instant firedAt;
}

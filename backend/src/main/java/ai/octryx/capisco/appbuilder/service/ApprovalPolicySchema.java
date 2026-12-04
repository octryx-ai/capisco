package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.model.ApprovalPolicy;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Arrays;
import java.util.stream.Collectors;

/**
 * Rebuilds the CHECK constraint on approval_policy.target_type from {@link ApprovalPolicy.TargetType} at startup. A
 * new enum value then works without a separate migration.
 */
@Component
public class ApprovalPolicySchema {

    private static final Logger log = LoggerFactory.getLogger(ApprovalPolicySchema.class);
    private static final String CONSTRAINT = "approval_policy_target_type_check";

    private final TransactionTemplate writes;

    @PersistenceContext
    private EntityManager entityManager;

    public ApprovalPolicySchema(PlatformTransactionManager transactions) {
        this.writes = new TransactionTemplate(transactions);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void align() {
        String allowed = Arrays.stream(ApprovalPolicy.TargetType.values())
                .map(v -> "'" + v.name() + "'")
                .collect(Collectors.joining(", "));
        try {
            writes.executeWithoutResult(status -> {
                entityManager.createNativeQuery(
                        "ALTER TABLE approval_policy DROP CONSTRAINT IF EXISTS " + CONSTRAINT)
                        .executeUpdate();
                entityManager.createNativeQuery("ALTER TABLE approval_policy ADD CONSTRAINT "
                        + CONSTRAINT + " CHECK (target_type IN (" + allowed + "))")
                        .executeUpdate();
            });
        } catch (RuntimeException e) {
            /*
             * Never a reason for the application not to start. The likeliest
             * cause is a row already holding a value the enum no longer has -
             * which is worth a loud line in the log and a look, not a refusal
             * to come up.
             */
            log.warn("The approval policy target check could not be aligned with the enum ({}):"
                    + " {}", allowed, e.getMessage());
        }
    }
}

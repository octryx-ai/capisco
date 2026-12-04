package ai.octryx.capisco.audit.config;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Unique index so every audit chain entry has at most one successor, making a branch impossible at the database.
 * Only for chained rows (entry_hash set).
 */
@Component
public class AuditChainConstraint {

    private static final Logger logger = LoggerFactory.getLogger(AuditChainConstraint.class);

    @PersistenceContext
    private EntityManager entityManager;

    // Not @PostConstruct: the transaction proxy does not stand yet at that
    // point, the statement would run without a transaction and was silently
    // discarded.
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void create() {
        try {
            entityManager.createNativeQuery(
                    "CREATE UNIQUE INDEX IF NOT EXISTS ux_audit_log_chain "
                            + "ON audit_log (prev_hash) WHERE entry_hash IS NOT NULL")
                    .executeUpdate();
            logger.info("Audit chain: at most one successor per predecessor is enforced");
        } catch (Exception e) {
            // No reason to prevent the start: the lock during appending still
            // applies, and the verification would report a branch.
            logger.warn("Audit chain: the constraint could not be created ({}). "
                    + "The chain is then protected by the lock alone.", e.getMessage());
        }
    }
}

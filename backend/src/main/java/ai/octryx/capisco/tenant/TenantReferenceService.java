package ai.octryx.capisco.tenant;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Hands out the next tenant reference, once each.
 *
 * <p>See {@link TenantReferenceSequence} for why this counts rather than asks
 * the tenants what the highest one is.
 */
@Service
public class TenantReferenceService {

    private static final Logger log = LoggerFactory.getLogger(TenantReferenceService.class);

    @PersistenceContext
    private EntityManager entityManager;

    /** The next free reference, reserved for the caller. The lock is the whole point of the method. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public long next() {
        TenantReferenceSequence counter = entityManager.find(
                TenantReferenceSequence.class, TenantReferenceSequence.ROW,
                LockModeType.PESSIMISTIC_WRITE);
        if (counter == null) {
            counter = new TenantReferenceSequence(startingPoint());
            entityManager.persist(counter);
            log.info("Tenant reference counter started at {}", counter.getNextValue());
        }
        return counter.issue();
    }

    /**
     * Where the counter begins on an installation that already has tenants. Above every reference
     * in use, not above the count of them.
     */
    private long startingPoint() {
        Number highest = (Number) entityManager.createNativeQuery("""
                SELECT COALESCE(MAX(CAST(external_key AS BIGINT)), 0)
                  FROM tenants
                 WHERE external_key ~ '^[0-9]+$'
                """).getSingleResult();
        return highest.longValue() + 1;
    }
}

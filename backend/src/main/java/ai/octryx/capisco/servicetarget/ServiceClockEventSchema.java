package ai.octryx.capisco.servicetarget;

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
 * Rebuilds the CHECK constraint on service_clock_event.kind from {@link ServiceClockEvent.Kind} at startup, so a new
 * kind works on databases created before it (schema updates never widen an existing check).
 */
@Component
public class ServiceClockEventSchema {

    private static final Logger log = LoggerFactory.getLogger(ServiceClockEventSchema.class);
    private static final String CONSTRAINT = "service_clock_event_kind_check";

    private final TransactionTemplate writes;

    @PersistenceContext
    private EntityManager entityManager;

    public ServiceClockEventSchema(PlatformTransactionManager transactions) {
        this.writes = new TransactionTemplate(transactions);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void align() {
        String allowed = Arrays.stream(ServiceClockEvent.Kind.values()).map(v -> "'" + v.name() + "'")
                .collect(Collectors.joining(", "));
        try {
            writes.executeWithoutResult(status -> {
                entityManager.createNativeQuery("ALTER TABLE service_clock_event DROP CONSTRAINT IF EXISTS " + CONSTRAINT)
                        .executeUpdate();
                entityManager.createNativeQuery("ALTER TABLE service_clock_event ADD CONSTRAINT " + CONSTRAINT
                        + " CHECK (kind IN (" + allowed + "))").executeUpdate();
            });
        } catch (RuntimeException e) {
            // Never a reason not to start; a row with an unknown kind is worth a look, not a refusal to come up.
            log.warn("The service clock event kind check could not be aligned ({}): {}", allowed, e.getMessage());
        }
    }
}

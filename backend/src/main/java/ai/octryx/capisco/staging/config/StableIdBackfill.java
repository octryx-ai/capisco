package ai.octryx.capisco.staging.config;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;

/**
 * Hands out stable identifiers to objects that existed before they were introduced. {@code @PrePersist} only takes
 * effect on CREATION.
 */
@Component
public class StableIdBackfill {

    private static final Logger logger = LoggerFactory.getLogger(StableIdBackfill.class);

    /** Tables with a stable identifier. Order does not matter, each on its own. */
    private static final List<String> TABLES = List.of(
            "appbuilder_page",
            "mapping_lists",
            "menu_items",
            "appbuilder_custom_widgets",
            "workflows",
            "workflow_action_buttons",
            "appbuilder_dialog_definition",
            "appbuilder_query_definition",
            "service_connection",
            "business_calendar",
            "datasources",
            "datasets"
    );

    @PersistenceContext
    private EntityManager entityManager;

    private final TransactionTemplate single;

    public StableIdBackfill(PlatformTransactionManager transactionManagement) {
        this.single = new TransactionTemplate(transactionManagement);
        this.single.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /*
     * EVERY table in its OWN transaction. In Postgres a failed statement poisons the whole transaction: everything
     * after it is rejected with "current transaction is aborted".
     */
    @EventListener(ApplicationReadyEvent.class)
    public void backfill() {
        int totalCount = 0;
        for (String table : TABLES) {
            try {
                Integer n = single.execute(status -> entityManager.createNativeQuery(
                        "UPDATE " + table + " SET uuid = gen_random_uuid()::text WHERE uuid IS NULL")
                        .executeUpdate());
                if (n != null && n > 0) {
                    totalCount += n;
                    logger.info("Stable identifier filled in: {} rows in {}", n, table);
                }
            } catch (Exception e) {
                // A table that does not exist here is no cause for alarm - the others are taken care of all the same.
                logger.debug("Identifiers for {} not filled in: {}", table, e.getMessage());
            }
        }
        if (totalCount > 0) {
            logger.info("Stable identifiers: {} objects filled in in total", totalCount);
        }
    }
}

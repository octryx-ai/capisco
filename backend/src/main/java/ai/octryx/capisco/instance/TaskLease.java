package ai.octryx.capisco.instance;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Runs a scheduled task once per interval across the cluster, not once per pod; pods of one Deployment share a role.
 * One lease per task rather than one leader, so work spreads over free pods and a hung task delays only itself.
 */
@Service
public class TaskLease {

    private static final Logger log = LoggerFactory.getLogger(TaskLease.class);

    private final InstanceRole instance;
    private final TransactionTemplate writes;
    private volatile boolean ready;

    @PersistenceContext
    private EntityManager entityManager;

    public TaskLease(InstanceRole instance, PlatformTransactionManager transactions) {
        this.instance = instance;
        this.writes = new TransactionTemplate(transactions);
        // REQUIRES_NEW: the record of the attempt survives a failed run, and the lease commits in milliseconds.
        this.writes.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void createStore() {
        try {
            ensure();
        } catch (RuntimeException e) {
            log.warn("The task lease store could not be created: {}", e.getMessage());
        }
    }

    private void ensure() {
        if (ready) {
            return;
        }
        writes.executeWithoutResult(status -> entityManager.createNativeQuery("""
            CREATE TABLE IF NOT EXISTS scheduled_task_lease (
                name         varchar(120) PRIMARY KEY,
                holder       varchar(64),
                holder_name  text,
                acquired_at  timestamp,
                lease_until  timestamp,
                last_run_at  timestamp,
                last_run_ms  bigint,
                last_outcome varchar(24),
                runs         bigint NOT NULL DEFAULT 0
            )
            """).executeUpdate());
        ready = true;
    }

    /**
     * Runs the work if this pod wins the lease and the interval has passed; returns whether it ran.
     * {@code name} is the primary key (use the fully qualified method); {@code everySeconds} is the cluster-wide minimum gap.
     */
    public boolean runExclusively(String name, long everySeconds, Runnable work) {
        if (!instance.runsJobs()) {
            return false;
        }
        ensure();
        if (!acquire(name, everySeconds)) {
            return false;
        }
        long began = System.currentTimeMillis();
        String outcome = "DONE";
        try {
            work.run();
        } catch (RuntimeException e) {
            outcome = "FAILED";
            /*
             * Logged and swallowed, deliberately. A scheduled task that throws
             * would otherwise take Spring's scheduler thread with it and stop
             * every other task on this pod - one broken sweep silencing all the
             * others is the failure nobody notices.
             */
            log.error("Scheduled task {} failed: {}", name, e.getMessage(), e);
        } finally {
            release(name, outcome, System.currentTimeMillis() - began);
        }
        return true;
    }

    /** Takes the lease in one {@code ON CONFLICT ... WHERE} statement if it is free and the task is due. */
    // Through the template, not @Transactional: the self-call from runExclusively bypasses the proxy.
    private boolean acquire(String name, long everySeconds) {
        return Boolean.TRUE.equals(writes.execute(status -> takeLease(name, everySeconds)));
    }

    private boolean takeLease(String name, long everySeconds) {
        LocalDateTime now = LocalDateTime.now();
        /*
         * The lease outlives the interval on purpose. A task that takes longer
         * than its own interval would otherwise have its lease expire while it
         * is still working, and a second pod would start it again - the exact
         * double execution this exists to prevent, arriving through the back
         * door.
         */
        LocalDateTime until = now.plusSeconds(Math.max(everySeconds * 3, 60));
        int taken = entityManager.createNativeQuery("""
            INSERT INTO scheduled_task_lease (name, holder, holder_name, acquired_at, lease_until)
            VALUES (:name, :id, :instance, :now, :until)
            ON CONFLICT (name) DO UPDATE
               SET holder = :id, holder_name = :instance, acquired_at = :now, lease_until = :until
             WHERE (scheduled_task_lease.lease_until IS NULL
                    OR scheduled_task_lease.lease_until < :now)
               AND (scheduled_task_lease.last_run_at IS NULL
                    OR scheduled_task_lease.last_run_at < :due)
            """)
            .setParameter("name", name)
            .setParameter("id", instance.id())
            .setParameter("instance", instance.name())
            .setParameter("now", now)
            .setParameter("until", until)
            .setParameter("due", now.minusSeconds(everySeconds))
            .executeUpdate();
        return taken == 1;
    }

    /** Hands the lease back and records what happened. */
    private void release(String name, String outcome, long tookMs) {
        writes.executeWithoutResult(status -> giveLeaseBack(name, outcome, tookMs));
    }

    private void giveLeaseBack(String name, String outcome, long tookMs) {
        entityManager.createNativeQuery("""
            UPDATE scheduled_task_lease
               SET holder = NULL, holder_name = NULL, lease_until = NULL,
                   last_run_at = :now, last_run_ms = :took, last_outcome = :outcome,
                   runs = runs + 1
             WHERE name = :name AND holder = :id
            """)
            .setParameter("now", LocalDateTime.now()).setParameter("took", tookMs)
            .setParameter("outcome", outcome).setParameter("name", name)
            .setParameter("id", instance.id()).executeUpdate();
    }

    /**
     * What every scheduled task last did, and where.
     *
     * <p>The question a cluster makes hard and this makes easy: a task that has
     * not run for a week looks exactly like a task that runs every minute,
     * unless somebody wrote down when it last did.
     */
    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> tasks() {
        ensure();
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT name, holder_name, acquired_at, lease_until, last_run_at, last_run_ms,
                   last_outcome, runs, (lease_until IS NOT NULL AND lease_until > now()) AS busy
              FROM scheduled_task_lease ORDER BY name
            """).getResultList();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object[] row : rows) {
            Map<String, Object> task = new LinkedHashMap<>();
            task.put("task", row[0]);
            task.put("runningOn", Boolean.TRUE.equals(row[8]) ? row[1] : null);
            task.put("leaseUntil", row[3]);
            task.put("lastRunAt", row[4]);
            task.put("lastRunMs", row[5]);
            task.put("lastOutcome", row[6]);
            task.put("runs", row[7]);
            task.put("reading", Boolean.TRUE.equals(row[8])
                    ? "Running now on " + row[1] + "."
                    : row[4] == null ? "Has never run."
                            : "Last run " + row[4] + " (" + row[6] + ", " + row[5] + " ms).");
            out.add(task);
        }
        return out;
    }
}

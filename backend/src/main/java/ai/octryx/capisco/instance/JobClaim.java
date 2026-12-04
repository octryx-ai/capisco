package ai.octryx.capisco.instance;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Decides in the database which instance owns a job, so two instances never run it twice.
 * A renewable lease, not a flag: a dead owner's lease runs out, a slow owner keeps renewing.
 */
@Service
public class JobClaim {

    private static final Logger log = LoggerFactory.getLogger(JobClaim.class);

    private final InstanceRole instance;
    private final TransactionTemplate writes;
    private volatile boolean ready;

    @PersistenceContext
    private EntityManager entityManager;

    /** How long a claim holds unrenewed: longer than a GC pause, short enough that a crashed worker's jobs return within minutes. */
    @Value("${app.jobs.lease-seconds:120}")
    private int leaseSeconds;

    public JobClaim(InstanceRole instance, PlatformTransactionManager transactions) {
        this.instance = instance;
        this.writes = new TransactionTemplate(transactions);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void createStore() {
        try {
            ensure();
        } catch (RuntimeException e) {
            log.warn("The job claim columns could not be prepared: {}", e.getMessage());
        }
    }

    /**
     * Adds the claim columns to the existing job table.
     *
     * <p>On the table rather than in one of its own, deliberately: a claim that
     * lives beside the job cannot get out of step with it, and "who owns this"
     * is answered by the row somebody is already looking at.
     */
    private void ensure() {
        if (ready) {
            return;
        }
        writes.executeWithoutResult(status -> {
            for (String column : new String[] {
                    "claimed_by varchar(64)", "claimed_by_name text",
                    "claimed_at timestamp", "lease_until timestamp" }) {
                entityManager.createNativeQuery(
                        "ALTER TABLE workflow_jobs ADD COLUMN IF NOT EXISTS " + column)
                        .executeUpdate();
            }
            /*
             * The index the claim runs against. Without it, every worker scans
             * the whole job table every thirty seconds - which is the shape of
             * load that appears once the table is big and nobody connects it to
             * the queue.
             */
            entityManager.createNativeQuery("""
                CREATE INDEX IF NOT EXISTS idx_workflow_jobs_claimable
                    ON workflow_jobs (status, scheduled_time)
                """).executeUpdate();
        });
        ready = true;
    }

    /**
     * Takes ownership in one conditional update, committed in its own transaction before the work starts.
     * Returns true when this instance now owns the job; losing a race is an answer, not an error.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean claim(String jobId) {
        ensure();
        int taken = entityManager.createNativeQuery("""
            UPDATE workflow_jobs
               SET claimed_by = :id, claimed_by_name = :name, claimed_at = :now,
                   lease_until = :until
             WHERE job_id = :job
               AND (claimed_by IS NULL OR claimed_by = :id OR lease_until < :now)
            """)
            .setParameter("id", instance.id())
            .setParameter("name", instance.name())
            .setParameter("now", LocalDateTime.now())
            .setParameter("until", LocalDateTime.now().plusSeconds(leaseSeconds))
            .setParameter("job", jobId)
            .executeUpdate();
        return taken == 1;
    }

    /** Says the work is still going on, so a job longer than the lease is not taken over and run twice. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void renew(String jobId) {
        entityManager.createNativeQuery("""
            UPDATE workflow_jobs SET lease_until = :until
             WHERE job_id = :job AND claimed_by = :id
            """)
            .setParameter("until", LocalDateTime.now().plusSeconds(leaseSeconds))
            .setParameter("job", jobId)
            .setParameter("id", instance.id())
            .executeUpdate();
    }

    /** Gives a finished job back, so the row does not look owned for ever. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void release(String jobId) {
        entityManager.createNativeQuery("""
            UPDATE workflow_jobs SET claimed_by = NULL, claimed_by_name = NULL, lease_until = NULL
             WHERE job_id = :job AND claimed_by = :id
            """)
            .setParameter("job", jobId).setParameter("id", instance.id()).executeUpdate();
    }

    /**
     * The jobs that are being worked on right now, and by which instance. Each row names the claiming instance and
     * whether its lease is still being renewed.
     */
    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> inFlight() {
        ensure();
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT job_id, status, claimed_by, claimed_by_name, claimed_at, lease_until,
                   (lease_until < now()) AS lease_expired
              FROM workflow_jobs
             WHERE claimed_by IS NOT NULL AND status IN ('RUNNING', 'SCHEDULED', 'RETRY_SCHEDULED')
             ORDER BY claimed_at DESC
            """).getResultList();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object[] row : rows) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("job", row[0]);
            entry.put("status", row[1]);
            entry.put("instance", row[2]);
            entry.put("instanceName", row[3]);
            entry.put("claimedAt", row[4]);
            entry.put("leaseUntil", row[5]);
            boolean expired = Boolean.TRUE.equals(row[6]);
            entry.put("leaseExpired", expired);
            entry.put("reading", expired
                    ? "The lease has run out - whoever claimed this is not renewing it, so"
                            + " another instance may take it over."
                    : "Held by " + row[3] + ", renewed and still running.");
            out.add(entry);
        }
        return out;
    }
}

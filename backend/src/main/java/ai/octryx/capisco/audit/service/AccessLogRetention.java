package ai.octryx.capisco.audit.service;

import ai.octryx.capisco.audit.repository.AccessLogEntryRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/**
 * Retention period for the technical access log ({@code audit_logs}); never touches the audit record.
 * Configurable, {@code 0} means never delete.
 */
@Service
public class AccessLogRetention {

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.instance.InstanceRole instanceRole;

    /** Whether scheduled work belongs to this process; true when the role is unknown (single instance, tests). */
    private boolean runsJobs() {
        return instanceRole == null || instanceRole.runsJobs();
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.instance.TaskLease taskLease;

    /** Runs the work once across the cluster via the task lease; directly when there is no lease service. */
    private void once(String task, long everySeconds, Runnable work) {
        if (!runsJobs()) {
            return;
        }
        if (taskLease == null) {
            work.run();
            return;
        }
        taskLease.runExclusively(task, everySeconds, work);
    }


    private static final Logger log = LoggerFactory.getLogger(AccessLogRetention.class);

    /** How long calls are kept; {@code 0} means unlimited. */
    @Value("${app.audit.access-log.retention-days:90}")
    private int retentionDays;

    private final AccessLogEntryRepository store;

    public AccessLogRetention(AccessLogEntryRepository store) {
        this.store = store;
    }

    /** Purge once a day, at night, when a large DELETE does not slow down calls. */
    // No timer: the housekeeping rule "access-log" sweeps this table; kept callable for direct callers and tests.
    @Transactional
    public void purge() {
        once("AccessLogRetention.purge", 86400L, this::purgeNow);
    }

    /** The work itself. Called only by the pod that won the lease. */
    void purgeNow() {
        int days = retentionDays;
        if (days <= 0) {
            log.debug("AccessLogEntry: no retention period configured - nothing deleted");
            return;
        }
        LocalDateTime limit = LocalDateTime.now().minusDays(days);
        int deleted = store.deleteOlderThan(limit);
        // Always report, the zero too: a cleaner that stays silent cannot be told
        // apart from one that does not run - and then one looks for the reason
        // for the growing table somewhere else.
        log.info("AccessLogEntry cleaned up: {} calls older than {} days (before {}) deleted."
                        + " The audit trail (audit_log) is not affected by this.",
                deleted, days, limit);
    }
}

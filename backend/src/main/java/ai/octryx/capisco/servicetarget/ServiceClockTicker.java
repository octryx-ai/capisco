package ai.octryx.capisco.servicetarget;

import ai.octryx.capisco.instance.InstanceRole;
import ai.octryx.capisco.instance.TaskLease;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Checks the clocks for warnings and breaches every 30 seconds ({@code app.service-targets.tick-ms}), on one job
 * instance of the cluster at a time.
 */
@Component
public class ServiceClockTicker {

    private static final Logger log = LoggerFactory.getLogger(ServiceClockTicker.class);

    private final ServiceClocks clocks;
    private final TransactionTemplate tx;

    @Autowired(required = false)
    private InstanceRole instanceRole;

    @Autowired(required = false)
    private TaskLease taskLease;

    @Value("${app.service-targets.tick-ms:30000}")
    private long tickMs = 30000;

    public ServiceClockTicker(ServiceClocks clocks, PlatformTransactionManager transactions) {
        this.clocks = clocks;
        this.tx = new TransactionTemplate(transactions);
        this.tx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Scheduled(initialDelayString = "${app.service-targets.tick-ms:30000}", fixedDelayString = "${app.service-targets.tick-ms:30000}")
    public void tick() {
        once("ServiceClockTicker.tick", Math.max(1, tickMs / 1000 - 1), this::check);
    }

    private void once(String task, long everySeconds, Runnable work) {
        if (instanceRole != null && !instanceRole.runsJobs()) return;
        if (taskLease == null) work.run();
        else taskLease.runExclusively(task, everySeconds, work);
    }

    void check() {
        try {
            int done = clocks.tick(step -> tx.executeWithoutResult(s -> step.run()));
            if (done > 0) log.info("Service targets: {} warnings or breaches announced", done);
        } catch (RuntimeException e) {
            log.warn("Service target check failed: {}", e.getMessage());
        }
    }
}

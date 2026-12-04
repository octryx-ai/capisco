package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.instance.InstanceRole;
import ai.octryx.capisco.instance.TaskLease;

/** Runs scheduled work once across the cluster: only on job-running instances and under the task lease. */
final class ScheduledOnce {

    private ScheduledOnce() {
    }

    /** Without a role or lease (single instance, plain unit tests) the work runs directly. */
    static void run(InstanceRole role, TaskLease lease, String task, long everySeconds, Runnable work) {
        if (role != null && !role.runsJobs()) {
            return;
        }
        if (lease == null) {
            work.run();
            return;
        }
        lease.runExclusively(task, everySeconds, work);
    }
}

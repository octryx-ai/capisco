package ai.octryx.capisco.workflow.model;

/** Lifecycle of a scheduled workflow job. */
public enum JobStatus {
    SCHEDULED,
    RUNNING,
    COMPLETED,
    /** Failed and exceeded the maximum number of retries. */
    FAILED,
    CANCELLED,
    RETRY_SCHEDULED;

    public boolean canExecute() {
        return this == SCHEDULED || this == RETRY_SCHEDULED;
    }
}

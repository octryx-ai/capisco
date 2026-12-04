package ai.octryx.capisco.workflow.model;

/** Processing status of a workflow event. */
public enum EventStatus {
    PENDING,
    SENT,
    FAILED,
    CANCELLED
}

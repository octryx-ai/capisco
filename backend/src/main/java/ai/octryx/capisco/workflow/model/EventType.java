package ai.octryx.capisco.workflow.model;

/** Delivery channel of a workflow event. */
public enum EventType {
    EMAIL,
    IN_APP,
    SLACK,
    WEBHOOK,
    SMS
}

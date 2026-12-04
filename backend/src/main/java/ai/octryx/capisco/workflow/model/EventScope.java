package ai.octryx.capisco.workflow.model;

/** Who a workflow event targets. */
public enum EventScope {
    USER,
    ROLE,
    /** All users of the tenant. */
    TENANT,
    /** Targets determined by custom logic. */
    CUSTOM
}

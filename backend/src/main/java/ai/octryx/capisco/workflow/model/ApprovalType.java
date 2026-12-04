package ai.octryx.capisco.workflow.model;

/** Kind of approval process. */
public enum ApprovalType {
    /** Another user must review and approve. */
    REVIEW,
    /** The requesting user confirms manually. */
    MANUAL_CONFIRMATION,
    /** Decided by an external approval system. */
    EXTERNAL
}

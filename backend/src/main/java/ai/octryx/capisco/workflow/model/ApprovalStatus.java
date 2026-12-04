package ai.octryx.capisco.workflow.model;

/** Status of an approval request; rejected and expired approvals follow their own handle. */
public enum ApprovalStatus {
    PENDING,
    APPROVED,
    REJECTED,
    EXPIRED
}

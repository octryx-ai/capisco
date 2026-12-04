package ai.octryx.capisco.appbuilder.service;

/**
 * Marks the current thread as executing an approved action, set only by ActionApprovalService. Write services let
 * policed targets through only while it is active; HTTP self-calls do not carry it.
 */
public final class ApprovalExecutionContext {

    private static final ThreadLocal<Long> ACTIVE_APPROVAL = new ThreadLocal<>();

    private ApprovalExecutionContext() {
    }

    public static boolean isActive() {
        return ACTIVE_APPROVAL.get() != null;
    }

    public static Long activeApprovalId() {
        return ACTIVE_APPROVAL.get();
    }

    static void open(Long approvalId) {
        ACTIVE_APPROVAL.set(approvalId);
    }

    static void close() {
        ACTIVE_APPROVAL.remove();
    }
}

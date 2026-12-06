package ai.octryx.capisco.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * Authentication details of a workflow run that continues after an approval decision: the run acts as its initiator,
 * and this records who decided. Audit entries written during such a run name both.
 *
 * @param outcome approved, rejected or expired
 */
public record ApprovalDecision(String approvalId, String decidedBy, String outcome) {

    /** The decision behind the current thread's run, or null outside a resumed run. */
    public static ApprovalDecision current() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getDetails() instanceof ApprovalDecision d ? d : null;
    }

    /** The audit note, e.g. {@code approvedBy=reviewer approval=<id>}; expiry names no person. */
    public String auditNote() {
        String who = decidedBy == null || decidedBy.isBlank() ? "" : switch (outcome == null ? "" : outcome) {
            case "approved" -> "approvedBy=" + decidedBy + " ";
            case "rejected" -> "rejectedBy=" + decidedBy + " ";
            default -> "";
        };
        return who + "approval=" + approvalId + ("expired".equals(outcome) ? " expired" : "");
    }

    /** {@code details} with the note of the current decision appended, unchanged outside a resumed run. */
    public static String annotate(String details) {
        ApprovalDecision d = current();
        if (d == null) return details;
        return details == null || details.isBlank() ? d.auditNote() : details + " " + d.auditNote();
    }
}

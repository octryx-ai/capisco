package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.security.ApprovalDecision;
import ai.octryx.capisco.workflow.model.WorkflowApproval;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;

import java.util.function.Supplier;

/**
 * Who a run resumed after an approval acts as: the user who started it, with the roles they hold now, and the
 * decision in the details. An initiator who is gone or inactive leaves the run without a sign-in (fail closed).
 */
final class ApprovalRunIdentity {

    private static final Logger logger = LoggerFactory.getLogger(ApprovalRunIdentity.class);

    private final Supplier<UserDetailsService> users;

    ApprovalRunIdentity(Supplier<UserDetailsService> users) {
        this.users = users;
    }

    /** Runs {@code body} as the initiator on the current thread and restores the previous context afterwards. */
    void runAs(WorkflowApproval approval, String outcome, Runnable body) {
        var previous = SecurityContextHolder.getContext();
        var context = SecurityContextHolder.createEmptyContext();
        Authentication initiator = initiator(approval, outcome);
        if (initiator != null) context.setAuthentication(initiator);
        SecurityContextHolder.setContext(context);
        try {
            body.run();
        } finally {
            SecurityContextHolder.setContext(previous);
        }
    }

    Authentication initiator(WorkflowApproval approval, String outcome) {
        String name = approval.getRequestedBy();
        UserDetailsService source = users.get();
        if (source == null || name == null || name.isBlank()) return null;
        UserDetails user;
        try {
            user = source.loadUserByUsername(name);
        } catch (RuntimeException gone) {
            logger.warn("Approval {}: the initiator '{}' cannot be signed in again ({}); the run continues without rights",
                    approval.getApprovalId(), name, gone.getMessage());
            return null;
        }
        if (!user.isEnabled()) return null;
        var principal = new User(user.getUsername(), "", user.getAuthorities());
        var token = UsernamePasswordAuthenticationToken.authenticated(principal, null, user.getAuthorities());
        token.setDetails(new ApprovalDecision(approval.getApprovalId(), approval.getApprovedBy(), outcome));
        return token;
    }
}

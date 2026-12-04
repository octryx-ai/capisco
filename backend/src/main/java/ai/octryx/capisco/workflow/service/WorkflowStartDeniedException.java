package ai.octryx.capisco.workflow.service;

import org.springframework.security.access.AccessDeniedException;

/**
 * The running user holds none of the start node's {@code allowedRoles}; thrown before any node runs.
 * HTTP entry points answer 403 with the translatable key {@link #KEY}.
 */
public class WorkflowStartDeniedException extends AccessDeniedException {
    public static final String KEY = "workflow.startRoleDenied";

    public WorkflowStartDeniedException(String workflowName) {
        super("Workflow '" + workflowName + "' may only be started by the roles named on its start node");
    }

    /** Body shared by the controllers: {@code {success:false, error:<key>, message}}. */
    public java.util.Map<String, Object> body() {
        return java.util.Map.of("success", false, "error", KEY, "errorCode", KEY, "message", getMessage());
    }
}

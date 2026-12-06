package ai.octryx.capisco.workspace.ownership;

import org.springframework.security.access.AccessDeniedException;

/** The signed-in user may not build or run in the workspace concerned; answered with 403. */
public class WorkspaceAccessDenied extends AccessDeniedException {
    public WorkspaceAccessDenied(String message) { super(message); }
}

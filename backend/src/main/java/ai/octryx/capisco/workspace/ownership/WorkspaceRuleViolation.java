package ai.octryx.capisco.workspace.ownership;

/** A save that breaks a workspace rule (foreign reference, taken name, Global still in use); answered with 400. */
public class WorkspaceRuleViolation extends IllegalArgumentException {
    private final String code;

    public WorkspaceRuleViolation(String code, String message) {
        super(message);
        this.code = code;
    }

    /** Stable key the UI can translate. */
    public String code() { return code; }
}

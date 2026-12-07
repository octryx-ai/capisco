package ai.octryx.capisco.moduleapi.workflow;

import java.util.Map;

/**
 * One execution of an extension node. {@code settings} hold the node form with run variables already filled in;
 * {@code workspaceId} is the owning workspace of the workflow (null for a Global one).
 */
public record NodeCall(String nodeId, Map<String, Object> settings, Map<String, Object> variables, String username,
                       Long workspaceId, Long workflowId) {

    public NodeCall {
        settings = settings == null ? Map.of() : settings;
        variables = variables == null ? Map.of() : variables;
    }

    /** A setting as text; empty text when absent. */
    public String text(String name) {
        Object value = settings.get(name);
        return value == null ? "" : String.valueOf(value);
    }
}

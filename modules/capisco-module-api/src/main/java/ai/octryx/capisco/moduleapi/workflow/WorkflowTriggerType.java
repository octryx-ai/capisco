package ai.octryx.capisco.moduleapi.workflow;

import java.util.List;

/**
 * A kind of event that starts workflows, e.g. {@code message.received}. Administrators subscribe workflows to it;
 * an account trigger fires per inbound account, a workspace hook runs synchronously and a workspace event runs the
 * subscribed workflows of the event's workspace after the change was saved.
 */
public record WorkflowTriggerType(String id, String label, String description, List<String> payloadFields,
                                  boolean workspaceHook, boolean workspaceEvent) {

    public WorkflowTriggerType(String id, String label, String description, List<String> payloadFields) {
        this(id, label, description, payloadFields, false, false);
    }

    public WorkflowTriggerType(String id, String label, String description, List<String> payloadFields,
                               boolean workspaceHook) {
        this(id, label, description, payloadFields, workspaceHook, false);
    }

    /** A workspace event, fired by the core or a module through the workspace event gateway. */
    public static WorkflowTriggerType workspaceEvent(String id, String label, String description,
                                                     List<String> payloadFields) {
        return new WorkflowTriggerType(id, label, description, payloadFields, false, true);
    }

    public WorkflowTriggerType {
        payloadFields = payloadFields == null ? List.of() : List.copyOf(payloadFields);
    }
}

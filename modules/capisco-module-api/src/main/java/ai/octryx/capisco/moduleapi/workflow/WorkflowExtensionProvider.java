package ai.octryx.capisco.moduleapi.workflow;

import ai.octryx.capisco.moduleapi.messaging.MessagingHost;

import java.util.List;

/**
 * Entry point of a module that adds workflow trigger types and node types, named in
 * {@code META-INF/services/ai.octryx.capisco.moduleapi.workflow.WorkflowExtensionProvider}. Asked once at start; invalid
 * or taken ids are logged and left out.
 */
public interface WorkflowExtensionProvider {

    default List<WorkflowTriggerType> triggerTypes(MessagingHost host) {
        return List.of();
    }

    default List<WorkflowNodeType> nodeTypes(MessagingHost host) {
        return List.of();
    }
}

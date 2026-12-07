package ai.octryx.capisco.messaging.fixture;

import ai.octryx.capisco.moduleapi.messaging.MessagingHost;
import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowExtensionProvider;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import ai.octryx.capisco.moduleapi.workflow.WorkflowTriggerType;

import java.util.List;
import java.util.Map;

/** Test-only module: a trigger type, a node type, and a node that tries to take a core id. */
public class FixtureWorkflowProvider implements WorkflowExtensionProvider {

    @Override
    public List<WorkflowTriggerType> triggerTypes(MessagingHost host) {
        return List.of(new WorkflowTriggerType("message.received", "Message received", "A message arrived",
                List.of("conversation", "entryId")));
    }

    @Override
    public List<WorkflowNodeType> nodeTypes(MessagingHost host) {
        return List.of(node("echo.send"), node("conversation.add-message"));
    }

    static WorkflowNodeType node(String id) {
        return new WorkflowNodeType() {
            @Override public String id() { return id; }
            @Override public String label() { return "Module " + id; }
            @Override public String description() { return ""; }
            @Override public List<SettingField> settings() { return List.of(SettingField.text("to", "To", true)); }
            @Override public Map<String, Object> execute(NodeCall call) { return Map.of("echo", call.text("to")); }
        };
    }
}

package ai.octryx.capisco.conversation.workflow;

import ai.octryx.capisco.conversation.service.ConversationMerges;
import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * Workflow node "Merge conversations": moves a conversation into another of the same workspace and tenant. The old
 * reference keeps working, so answers to it land in the merged conversation.
 */
@Component
public class MergeConversationsNode implements WorkflowNodeType {

    private final ConversationMerges merges;
    private final ConversationNodeCalls calls;

    public MergeConversationsNode(ConversationMerges merges, ConversationNodeCalls calls) {
        this.merges = merges;
        this.calls = calls;
    }

    @Override public String id() { return "conversation.merge"; }

    @Override public String label() { return "conversation.node.merge"; }

    @Override public String description() { return "conversation.node.merge.description"; }

    @Override
    public List<SettingField> settings() {
        return List.of(SettingField.text("conversation", "conversation.node.mergeSource", true),
                SettingField.text("into", "conversation.node.mergeTarget", true));
    }

    @Override
    public Map<String, Object> execute(NodeCall call) {
        var into = merges.merge(call.text("conversation").strip(), call.text("into").strip(), calls.actor(call));
        return Map.of("conversation", into.getPublicRef(), "mergedFrom", call.text("conversation").strip());
    }
}

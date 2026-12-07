package ai.octryx.capisco.conversation.workflow;

import ai.octryx.capisco.conversation.service.ConversationMerges;
import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * Workflow node "Split conversation": moves chosen entries into a new conversation with the same participants. The
 * result names the new conversation, so the workflow can e.g. create its own record for it.
 */
@Component
public class SplitConversationNode implements WorkflowNodeType {

    private final ConversationMerges merges;
    private final ConversationNodeCalls calls;

    public SplitConversationNode(ConversationMerges merges, ConversationNodeCalls calls) {
        this.merges = merges;
        this.calls = calls;
    }

    @Override public String id() { return "conversation.split"; }

    @Override public String label() { return "conversation.node.split"; }

    @Override public String description() { return "conversation.node.split.description"; }

    @Override
    public List<SettingField> settings() {
        return List.of(SettingField.text("conversation", "conversation.node.conversation", true),
                SettingField.text("entryIds", "conversation.node.splitEntries", true),
                SettingField.text("subject", "conversation.node.splitSubject", false));
    }

    @Override
    public Map<String, Object> execute(NodeCall call) {
        List<String> ids = ConversationNodeCalls.list(call.settings().get("entryIds"));
        String from = call.text("conversation").strip();
        var created = merges.split(from, ids, call.text("subject").strip(), calls.actor(call));
        return Map.of("conversation", created.getPublicRef(), "splitFrom", from, "entries", ids);
    }
}

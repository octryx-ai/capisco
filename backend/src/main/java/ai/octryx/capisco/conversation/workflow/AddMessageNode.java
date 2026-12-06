package ai.octryx.capisco.conversation.workflow;

import ai.octryx.capisco.conversation.model.EntryVisibility;
import ai.octryx.capisco.conversation.service.EntryKinds;
import ai.octryx.capisco.conversation.service.NewEntry;
import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * Workflow node "Add message": stores a sent or received message in a conversation. With a channel, a public sent
 * message is queued in the outbox in the same transaction.
 */
@Component
public class AddMessageNode implements WorkflowNodeType {

    private final ConversationNodeCalls calls;

    public AddMessageNode(ConversationNodeCalls calls) {
        this.calls = calls;
    }

    @Override public String id() { return "conversation.add-message"; }

    @Override public String label() { return "conversation.node.addMessage"; }

    @Override public String description() { return "conversation.node.addMessage.description"; }

    @Override
    public List<SettingField> settings() {
        return List.of(SettingField.text("conversation", "conversation.node.conversation", false),
                SettingField.text("entryId", "conversation.node.entryId", false),
                SettingField.select("kind", "conversation.node.kind", List.of("out", "in"), "out"),
                SettingField.select("visibility", "conversation.node.visibility", List.of("public", "internal"),
                        "public"),
                SettingField.text("recipients", "conversation.node.recipients", false),
                SettingField.text("subject", "conversation.node.subject", false),
                new SettingField("text", "conversation.node.text", SettingField.Type.MULTILINE, true, List.of(),
                        null, null),
                SettingField.text("channel", "conversation.node.channel", false));
    }

    @Override
    public Map<String, Object> execute(NodeCall call) {
        EntryVisibility visibility = "internal".equalsIgnoreCase(call.text("visibility").trim())
                ? EntryVisibility.INTERNAL : EntryVisibility.PUBLIC;
        String channel = call.text("channel").trim();
        String entryId = call.text("entryId").trim();
        return calls.write(call, new NewEntry(EntryKinds.parse(call.text("kind").isBlank() ? "out" : call.text("kind")),
                visibility, null, null, ConversationNodeCalls.list(call.settings().get("recipients")),
                call.text("subject"), call.text("text"), null, entryId.isEmpty() ? null : entryId,
                channel.isEmpty() ? null : channel, null, null));
    }
}

package ai.octryx.capisco.conversation.workflow;

import ai.octryx.capisco.conversation.service.NewEntry;
import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/** Workflow node "Add note": an internal note in a conversation, never sent to anyone outside the team. */
@Component
public class AddNoteNode implements WorkflowNodeType {

    private final ConversationNodeCalls calls;

    public AddNoteNode(ConversationNodeCalls calls) {
        this.calls = calls;
    }

    @Override public String id() { return "conversation.add-note"; }

    @Override public String label() { return "conversation.node.addNote"; }

    @Override public String description() { return "conversation.node.addNote.description"; }

    @Override
    public List<SettingField> settings() {
        return List.of(SettingField.text("conversation", "conversation.node.conversation", false),
                SettingField.text("entryId", "conversation.node.entryId", false),
                new SettingField("text", "conversation.node.text", SettingField.Type.MULTILINE, true, List.of(),
                        null, null));
    }

    @Override
    public Map<String, Object> execute(NodeCall call) {
        String entryId = call.text("entryId").trim();
        NewEntry note = NewEntry.note(call.text("text"));
        return calls.write(call, new NewEntry(note.kind(), note.visibility(), null, null, List.of(), null,
                note.bodyText(), null, entryId.isEmpty() ? null : entryId, null, null, null));
    }
}

package ai.octryx.capisco.conversation.workflow;

import ai.octryx.capisco.conversation.service.ConversationStore;
import ai.octryx.capisco.conversation.service.ConversationWriter;
import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

/**
 * Workflow node "Link conversation to record": ties a conversation that is about no record yet, e.g. one a mail
 * started, to the object or row a workflow made for it, so pages, snippets and events know what it is about.
 */
@Component
public class LinkConversationRecordNode implements WorkflowNodeType {

    private final ConversationStore store;
    private final ConversationWriter writer;
    private final ConversationNodeCalls calls;

    public LinkConversationRecordNode(ConversationStore store, ConversationWriter writer, ConversationNodeCalls calls) {
        this.store = store;
        this.writer = writer;
        this.calls = calls;
    }

    @Override public String id() { return "conversation.link-record"; }

    @Override public String label() { return "conversation.node.linkRecord"; }

    @Override public String description() { return "conversation.node.linkRecord.description"; }

    @Override
    public List<SettingField> settings() {
        return List.of(SettingField.text("conversation", "conversation.node.conversation", true),
                SettingField.select("recordKind", "conversation.node.recordKind", List.of(
                        SettingField.option("OBJECT", "Ontology object"), SettingField.option("ROW", "Dataset row")), "OBJECT"),
                SettingField.text("recordType", "conversation.node.recordType", true),
                SettingField.text("recordKey", "conversation.node.recordKey", true));
    }

    @Override
    @Transactional
    public Map<String, Object> execute(NodeCall call) {
        String reference = call.text("conversation").strip();
        String kind = call.text("recordKind").isBlank() ? "OBJECT" : call.text("recordKind");
        String type = call.text("recordType").strip();
        String key = call.text("recordKey").strip();
        var actor = calls.actor(call);
        boolean linked = store.link(reference, kind, type, key, actor);
        if (linked) {
            store.resolve(reference).ifPresent(c -> writer.event(c, "record-linked", "About " + type + " " + key,
                    call.username() == null ? "system" : call.username()));
        }
        return Map.of("success", true, "conversation", reference, "linked", linked);
    }
}

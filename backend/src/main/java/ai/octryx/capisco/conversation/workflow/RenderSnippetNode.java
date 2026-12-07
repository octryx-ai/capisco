package ai.octryx.capisco.conversation.workflow;

import ai.octryx.capisco.conversation.snippet.ConversationSnippets;
import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/** Workflow node "Fill snippet": a team snippet's text for a conversation, e.g. for an automatic answer. */
@Component
public class RenderSnippetNode implements WorkflowNodeType {

    private final ConversationSnippets snippets;
    private final ConversationNodeCalls calls;
    private final ObjectMapper json;

    public RenderSnippetNode(ConversationSnippets snippets, ConversationNodeCalls calls, ObjectMapper json) {
        this.snippets = snippets;
        this.calls = calls;
        this.json = json;
    }

    @Override public String id() { return "conversation.fill-snippet"; }

    @Override public String label() { return "conversation.node.fillSnippet"; }

    @Override public String description() { return "conversation.node.fillSnippet.description"; }

    @Override
    public List<SettingField> settings() {
        return List.of(SettingField.text("snippet", "conversation.node.snippet", true),
                SettingField.text("conversation", "conversation.node.conversation", true),
                new SettingField("prompts", "conversation.node.snippetPrompts", SettingField.Type.MULTILINE, false,
                        List.of(), null, "conversation.node.snippetPrompts.help"));
    }

    @Override
    public Map<String, Object> execute(NodeCall call) {
        Map<String, String> prompts;
        try {
            prompts = call.text("prompts").isBlank() ? Map.of()
                    : json.readValue(call.text("prompts"), new TypeReference<Map<String, String>>() { });
        } catch (Exception e) {
            throw new IllegalArgumentException("The values are a JSON object of texts");
        }
        long id;
        try {
            id = Long.parseLong(call.text("snippet").strip());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Name the snippet by its number");
        }
        String text = snippets.render(calls.actor(call), id, call.text("conversation").strip(), prompts);
        return Map.of("text", text);
    }
}

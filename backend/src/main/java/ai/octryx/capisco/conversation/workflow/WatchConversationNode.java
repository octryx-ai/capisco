package ai.octryx.capisco.conversation.workflow;

import ai.octryx.capisco.conversation.model.ConversationWatcher;
import ai.octryx.capisco.conversation.service.ConversationWatchers;
import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Workflow node "Watch conversation": adds a user as watcher (by default the one running the workflow) or removes
 * them. The page the workflow was started from is remembered, so the watcher is checked against it when notified.
 */
@Component
public class WatchConversationNode implements WorkflowNodeType {

    /** The run input key the core sets to the page a workflow was started from. */
    public static final String PAGE_VARIABLE = "_pageId";

    private final ConversationWatchers watchers;
    private final ConversationNodeCalls calls;

    public WatchConversationNode(ConversationWatchers watchers, ConversationNodeCalls calls) {
        this.watchers = watchers;
        this.calls = calls;
    }

    @Override public String id() { return "conversation.watch"; }

    @Override public String label() { return "conversation.node.watch"; }

    @Override public String description() { return "conversation.node.watch.description"; }

    @Override
    public List<SettingField> settings() {
        return List.of(SettingField.text("conversation", "conversation.node.conversation", true),
                new SettingField("user", "conversation.node.watchUser", SettingField.Type.TEXT, false, List.of(), null,
                        "conversation.node.watchUser.help"),
                SettingField.select("action", "conversation.node.watchAction", List.of(SettingField.option("watch", "Watch"),
                        SettingField.option("stop", "Stop watching")), "watch"),
                SettingField.select("level", "conversation.node.watchLevel", List.of(
                        SettingField.option("all", "Messages and notes"), SettingField.option("messages", "Messages only")),
                        "all"));
    }

    @Override
    public Map<String, Object> execute(NodeCall call) {
        String reference = call.text("conversation").strip();
        String user = call.text("user").isBlank() ? call.username() : call.text("user").strip();
        var actor = calls.actor(call);
        if ("stop".equals(call.text("action"))) {
            boolean removed = watchers.stop(reference, user, actor);
            return Map.of("success", true, "conversation", reference, "user", user, "watching", false, "removed", removed);
        }
        var level = "messages".equals(call.text("level").toLowerCase(Locale.ROOT)) ? ConversationWatcher.Level.MESSAGES
                : ConversationWatcher.Level.ALL;
        watchers.watch(reference, user, page(call.variables().get(PAGE_VARIABLE)), level, actor);
        return Map.of("success", true, "conversation", reference, "user", user, "watching", true);
    }

    static Long page(Object value) {
        if (value instanceof Number n) return n.longValue();
        try {
            return value == null ? null : Long.valueOf(String.valueOf(value).strip());
        } catch (NumberFormatException e) {
            return null;
        }
    }
}

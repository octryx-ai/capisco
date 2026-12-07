package ai.octryx.capisco.workflow.event;

import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.util.*;

/**
 * Workflow node "Emit event": announces something the workflow did (e.g. "ticket.assigned") as a custom event of
 * its workspace, so other workflows subscribed to {@code event.<name>} run after this one's changes are saved.
 */
@Component
public class EmitEventNode implements WorkflowNodeType {

    private static final TypeReference<Map<String, Object>> OBJECT = new TypeReference<>() { };

    private final WorkspaceEvents events;
    private final ObjectMapper json;

    public EmitEventNode(WorkspaceEvents events, ObjectMapper json) {
        this.events = events;
        this.json = json;
    }

    @Override public String id() { return "event.emit"; }

    @Override public String label() { return "workspaceEvents.node.emit"; }

    @Override public String description() { return "workspaceEvents.node.emit.description"; }

    @Override
    public List<SettingField> settings() {
        return List.of(new SettingField("name", "workspaceEvents.node.name", SettingField.Type.TEXT, true, List.of(), null,
                        "workspaceEvents.node.name.help"),
                SettingField.text("conversation", "conversation.node.conversation", false),
                SettingField.text("record", "workspaceEvents.node.record", false),
                new SettingField("data", "workspaceEvents.node.data", SettingField.Type.MULTILINE, false, List.of(), null,
                        "workspaceEvents.node.data.help"));
    }

    @Override
    public Map<String, Object> execute(NodeCall call) {
        String type = type(call.text("name"));
        if (call.workspaceId() == null) throw new IllegalArgumentException("Only workspace workflows emit events");
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("name", type.substring("event.".length()));
        payload.put("data", data(call.text("data")));
        putIfPresent(payload, "conversation", call.text("conversation"));
        putIfPresent(payload, "record", call.text("record"));
        payload.put("emittedBy", call.workflowId());
        String key = "emit:" + UUID.randomUUID();
        events.publish(type, call.workspaceId(), payload, key);
        return Map.of("success", true, "event", type, "key", key);
    }

    /** {@code ticket.assigned} or {@code event.ticket.assigned} both name the event type {@code event.ticket.assigned}. */
    static String type(String name) {
        String n = name == null ? "" : name.strip().toLowerCase(Locale.ROOT);
        String type = n.startsWith("event.") ? n : "event." + n;
        if (!WorkspaceEvents.CUSTOM.matcher(type).matches()) {
            throw new IllegalArgumentException("An event name uses lower-case letters, digits, dots and hyphens");
        }
        return type;
    }

    private Map<String, Object> data(String text) {
        if (text == null || text.isBlank()) return Map.of();
        try {
            return json.readValue(text, OBJECT);
        } catch (Exception e) {
            throw new IllegalArgumentException("The event data is a JSON object");
        }
    }

    private static void putIfPresent(Map<String, Object> payload, String key, String value) {
        if (value != null && !value.isBlank()) payload.put(key, value.strip());
    }
}

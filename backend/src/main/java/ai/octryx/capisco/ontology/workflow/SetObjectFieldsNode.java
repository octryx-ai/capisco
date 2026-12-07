package ai.octryx.capisco.ontology.workflow;

import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import ai.octryx.capisco.ontology.fields.ObjectFieldStore.Changed;
import ai.octryx.capisco.ontology.runtime.ObjectFields;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Workflow node "Set object fields": writes record fields of an object, checked by kind. With a user behind the run
 * their rights to the object and each field apply; the result lists what changed.
 */
@Component
public class SetObjectFieldsNode implements WorkflowNodeType {

    private final ObjectFields fields;
    private final ObjectFieldCalls calls;

    public SetObjectFieldsNode(ObjectFields fields, ObjectFieldCalls calls) {
        this.fields = fields;
        this.calls = calls;
    }

    @Override public String id() { return "object.set-fields"; }

    @Override public String label() { return "objectFields.node.set"; }

    @Override public String description() { return "objectFields.node.set.description"; }

    @Override
    public List<SettingField> settings() {
        return List.of(SettingField.text("objectType", "objectFields.node.objectType", false),
                SettingField.text("objectId", "objectFields.node.objectId", false),
                new SettingField("valuesFrom", "objectFields.node.valuesFrom", SettingField.Type.TEXT, false, List.of(),
                        "fields", "objectFields.node.valuesFrom.help"),
                new SettingField("values", "objectFields.node.values", SettingField.Type.MULTILINE, false, List.of(), null,
                        "objectFields.node.values.help"));
    }

    @Override
    public Map<String, Object> execute(NodeCall call) {
        String type = calls.type(call);
        String id = calls.id(call);
        Map<String, Object> values = calls.values(call);
        String source = "workflow " + call.workflowId();
        List<Changed> changed = calls.byUser(call) ? fields.set(calls.workspace(call), type, id, values, source)
                : fields.setAsSystem(call.workspaceId(), type, id, values, source);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("objectType", type);
        result.put("objectId", id);
        result.put("changed", changed.stream().map(Changed::field).toList());
        return result;
    }
}

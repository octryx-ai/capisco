package ai.octryx.capisco.ontology.workflow;

import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import ai.octryx.capisco.ontology.runtime.ObjectFields;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * Workflow node "Read object fields": the record fields of an object as {@code values}, a choice by its label and an
 * object field by the title of the object it points at. A user behind the run sees only the fields open to them.
 */
@Component
public class GetObjectFieldsNode implements WorkflowNodeType {

    private final ObjectFields fields;
    private final ObjectFieldCalls calls;

    public GetObjectFieldsNode(ObjectFields fields, ObjectFieldCalls calls) {
        this.fields = fields;
        this.calls = calls;
    }

    @Override public String id() { return "object.get-fields"; }

    @Override public String label() { return "objectFields.node.get"; }

    @Override public String description() { return "objectFields.node.get.description"; }

    @Override
    public List<SettingField> settings() {
        return List.of(SettingField.text("objectType", "objectFields.node.objectType", false),
                SettingField.text("objectId", "objectFields.node.objectId", false));
    }

    @Override
    public Map<String, Object> execute(NodeCall call) {
        String type = calls.type(call);
        String id = calls.id(call);
        Map<String, Object> values = calls.byUser(call) ? fields.values(calls.workspace(call), type, id)
                : fields.valuesAsSystem(call.workspaceId(), type, id);
        return Map.of("success", true, "objectType", type, "objectId", id, "values", values);
    }
}

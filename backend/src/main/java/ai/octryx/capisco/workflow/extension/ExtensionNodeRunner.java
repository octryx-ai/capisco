package ai.octryx.capisco.workflow.extension;

import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.service.WorkflowValueResolver;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Runs an {@code extensionNode} of a workflow graph: finds its node type, fills the run variables into the declared
 * settings only, and hands the call to the type. Failures become a result with {@code success=false}.
 */
@Component
public class ExtensionNodeRunner {

    private final WorkflowExtensions extensions;
    private final WorkflowRepository workflows;

    public ExtensionNodeRunner(WorkflowExtensions extensions, WorkflowRepository workflows) {
        this.extensions = extensions;
        this.workflows = workflows;
    }

    public Map<String, Object> run(String nodeId, Map<String, Object> data, Map<String, Object> configuration,
                                   Map<String, Object> vars, Map<String, Object> context) {
        Object type = data == null ? null : data.get("extensionType");
        WorkflowNodeType node = extensions.node(type == null ? null : String.valueOf(type)).orElse(null);
        if (node == null) return failure("Unknown extension node type: " + type);
        Map<String, Object> raw = configuration == null ? Map.of() : configuration;
        Map<String, Object> settings = new LinkedHashMap<>();
        for (SettingField field : node.settings()) {
            Object value = raw.get(field.name());
            if (value == null && field.defaultValue() != null) value = field.defaultValue();
            if (value != null) settings.put(field.name(), WorkflowValueResolver.resolve(value, vars));
        }
        Long workflowId = number(context.get("workflowId"));
        Long workspaceId = workflowId == null ? null
                : workflows.findById(workflowId).map(Workflow::getWorkspaceId).orElse(null);
        Object username = context.get("username");
        try {
            Map<String, Object> result = node.execute(new NodeCall(nodeId, settings, vars,
                    username == null ? "system" : String.valueOf(username), workspaceId, workflowId));
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("success", true);
            if (result != null) out.putAll(result);
            return out;
        } catch (Exception e) {
            return failure(e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
        }
    }

    private static Map<String, Object> failure(String error) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("success", false);
        out.put("error", error);
        return out;
    }

    private static Long number(Object value) {
        if (value instanceof Number n) return n.longValue();
        try {
            return value == null ? null : Long.parseLong(String.valueOf(value));
        } catch (NumberFormatException e) {
            return null;
        }
    }
}

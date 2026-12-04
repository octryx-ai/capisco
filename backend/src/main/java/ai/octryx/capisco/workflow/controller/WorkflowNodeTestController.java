package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.service.ExpressionNodeService;
import ai.octryx.capisco.workflow.service.DecisionTableNodeService;
import ai.octryx.capisco.workflow.service.AggregatorNodeService;
import ai.octryx.capisco.workflow.service.FunctionNodeService;
import ai.octryx.capisco.workflow.service.JoinNodeService;
import ai.octryx.capisco.workflow.service.ValidationNodeService;
import ai.octryx.capisco.workflow.service.TransformNodeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/workflow")
@PreAuthorize("hasRole('ADMIN')") // node test runs caller-chosen SQL/scripts on any source
public class WorkflowNodeTestController {

    @Autowired
    private ExpressionNodeService expressionNodeService;

    @Autowired
    private DecisionTableNodeService decisionTableNodeService;

    @Autowired
    private AggregatorNodeService aggregatorNodeService;

    @Autowired
    private FunctionNodeService functionNodeService;

    @Autowired
    private JoinNodeService joinNodeService;

    @Autowired
    private ValidationNodeService validationNodeService;

    @Autowired
    private TransformNodeService transformNodeService;

    @Autowired
    private ai.octryx.capisco.workflow.service.KeyValueNodeService keyValueNodeService;

    @Autowired
    private ai.octryx.capisco.workflow.service.DataQueryNodeService dataQueryNodeService;

    @Autowired
    private ai.octryx.capisco.workflow.service.WorkflowExecutionService workflowExecutionService;

    @PostMapping("/node-test")
    public ResponseEntity<?> testNode(@RequestBody Map<String, Object> payload) {
        String nodeType = String.valueOf(payload.get("nodeType"));
        @SuppressWarnings("unchecked") Map<String, Object> configuration = (Map<String, Object>) payload.getOrDefault("configuration", Map.of());
        @SuppressWarnings("unchecked") Map<String, Object> variables = (Map<String, Object>) payload.getOrDefault("variables", Map.of());

        if ("keyValueNode".equalsIgnoreCase(nodeType)) {
            return ResponseEntity.ok(keyValueNodeService.execute(configuration, variables));
        }
        if ("dataQueryNode".equalsIgnoreCase(nodeType)) {
            return ResponseEntity.ok(dataQueryNodeService.execute(configuration, variables));
        }
        if ("scriptNode".equalsIgnoreCase(nodeType)) {
            String language = configuration.get("language") != null
                    ? String.valueOf(configuration.get("language")) : "javascript";
            Object content = configuration.get("scriptContent") != null
                    ? configuration.get("scriptContent") : configuration.get("script");
            if (content == null || String.valueOf(content).isBlank()) {
                return ResponseEntity.badRequest().body(Map.of(
                        "success", false,
                        "error", "No script stored - 'scriptContent' is missing"));
            }
            Map<String, Object> result = workflowExecutionService.executeScriptNode(
                    String.valueOf(content), language, variables);
            boolean error = result.get("error") != null;
            return ResponseEntity.ok(Map.of(
                    "success", !error,
                    "output", result,
                    "variables", result.keySet()));
        }
        if ("expressionNode".equalsIgnoreCase(nodeType)) {
            return ResponseEntity.ok(expressionNodeService.evaluate(configuration, variables));
        }
        if ("decisionTableNode".equalsIgnoreCase(nodeType)) {
            return ResponseEntity.ok(decisionTableNodeService.evaluate(configuration, variables));
        }
        if ("aggregatorNode".equalsIgnoreCase(nodeType)) {
            return ResponseEntity.ok(aggregatorNodeService.evaluate(configuration, variables));
        }
        if ("functionNode".equalsIgnoreCase(nodeType)) {
            return ResponseEntity.ok(functionNodeService.evaluate(configuration, variables));
        }
        if ("joinNode".equalsIgnoreCase(nodeType)) {
            return ResponseEntity.ok(joinNodeService.evaluate(configuration, variables));
        }
        if ("validationNode".equalsIgnoreCase(nodeType)) {
            return ResponseEntity.ok(validationNodeService.evaluate(configuration, variables));
        }
        if ("transformNode".equalsIgnoreCase(nodeType) || "dataTransformNode".equalsIgnoreCase(nodeType)) {
            return ResponseEntity.ok(transformNodeService.evaluate(configuration, variables));
        }
        return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Unsupported nodeType: " + nodeType));
    }
}

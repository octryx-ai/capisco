package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.workflow.service.HttpServiceClient;
import ai.octryx.capisco.workflow.service.WorkflowValueResolver;
import org.springframework.security.access.AccessDeniedException;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.asString;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.firstNonBlank;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.interpolate;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.resolveTemplate;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toInt;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toLong;

/** Nodes that talk to other services: scripts, audit, HTTP, events, queues, connectors and tenant properties. */
final class IntegrationNodes {

    private final EngineServices services;
    private final EngineJson json;

    IntegrationNodes(GraphRunner runner) {
        this.services = runner.services;
        this.json = runner.json;
    }

    NodeOutcome script(Map<String, Object> data, String nodeId, String type, RunState state) {
        boolean useLinkedScript = Boolean.TRUE.equals(data.get("useLinkedScript")) || data.get("linkedScriptId") != null;
        String language = data.get("language") != null ? String.valueOf(data.get("language")) : "javascript";

        Map<String, Object> result;
        if (useLinkedScript && data.get("linkedScriptId") != null) {
            result = services.workflowExecutionService.executeLinkedScript(toLong(data.get("linkedScriptId")), state.vars);
        } else {
            String content = firstNonBlank(asString(data.get("scriptContent")), asString(data.get("script")));
            if (content == null || content.isBlank()) {
                state.addStep(type, nodeId, "success", "Empty script - passed through");
                return NodeOutcome.ok();
            }
            result = services.workflowExecutionService.executeScriptNode(content, language, state.vars);
        }

        if (result.containsKey("error") && result.get("error") != null) {
            return NodeOutcome.fail(String.valueOf(result.get("error")));
        }
        state.recordResult(nodeId, data, result);
        state.vars.putAll(result);
        state.addStep(type, nodeId, "success", "Script executed successfully (language: " + language + ")");
        return NodeOutcome.ok();
    }

    /**
     * Business audit record (action, entityType, entityId; optional details, outcome).
     * Not fail-safe on purpose: without an audit record the flow aborts.
     */
    NodeOutcome audit(Map<String, Object> configuration, String nodeId, RunState state) {
        String actionName = asString(WorkflowValueResolver.resolve(configuration.get("action"), state.vars));
        String entityType = asString(WorkflowValueResolver.resolve(configuration.get("entityType"), state.vars));
        String entityId = asString(WorkflowValueResolver.resolve(configuration.get("entityId"), state.vars));
        if (actionName == null || actionName.isBlank() || entityType == null || entityType.isBlank()) {
            return NodeOutcome.fail("The audit record needs at least an action and an object kind");
        }

        Object rawDetails = configuration.get("details");
        String details;
        if (rawDetails instanceof Map<?, ?> fields) {
            StringBuilder sb = new StringBuilder();
            for (Map.Entry<?, ?> e : fields.entrySet()) {
                Object value = WorkflowValueResolver.resolve(e.getValue(), state.vars);
                sb.append(sb.length() == 0 ? "" : ", ").append(e.getKey()).append("=").append(value);
            }
            details = sb.toString();
        } else {
            details = asString(WorkflowValueResolver.resolve(rawDetails, state.vars));
        }
        String outcomeName = asString(WorkflowValueResolver.resolve(configuration.get("outcome"), state.vars));

        try {
            var entry = services.auditTrailService.writeAuditEntry(
                    actionName, entityType, entityId, details,
                    outcomeName == null || outcomeName.isBlank() ? "SUCCESS" : outcomeName,
                    toLong(state.context.get("workflowId")),
                    asString(state.context.get("workflowName")),
                    toInt(state.context.get("workflowVersion")),
                    nodeId,
                    asString(state.context.get("username")),
                    null);

            Map<String, Object> result = new LinkedHashMap<>();
            result.put("success", true);
            result.put("auditId", entry.getId());
            result.put("action", actionName);
            result.put("entityType", entityType);
            result.put("entityId", entityId);
            state.recordResult(nodeId, Map.of(), result);
            state.addStep("auditNode", nodeId, "success",
                    "Audit record " + entry.getId() + ": " + actionName + " " + entityType
                            + (entityId != null ? " " + entityId : ""));
            return NodeOutcome.ok();
        } catch (Exception e) {
            return NodeOutcome.fail("The audit record could not be written: " + e.getMessage());
        }
    }

    /** Follows "success", "redirect" or "timeout"; any other failure fails the node (error edge routing applies). */
    NodeOutcome http(Map<String, Object> configuration, String nodeId, RunState state) {
        HttpServiceClient.ServiceResponse response = services.httpServiceClient.executeRequest(configuration, state.vars);
        Map<String, Object> result = new HashMap<>();
        result.put("success", response.isSuccess());
        result.put("statusCode", response.getStatusCode());
        result.put("executionTimeMs", response.getExecutionTimeMs());
        if (response.isSuccess()) {
            result.put("response", response.getData());
            result.put("data", response.getData());
        } else {
            result.put("error", response.getErrorMessage());
        }
        state.vars.put(nodeId, result);

        int status = response.getStatusCode() != null ? response.getStatusCode() : 0;
        String errorMessage = response.getErrorMessage() != null ? response.getErrorMessage().toLowerCase() : "";
        String handle;
        if (response.isSuccess()) {
            handle = "success";
        } else if (status >= 300 && status < 400) {
            handle = "redirect";
        } else if (status == 408 || errorMessage.contains("timeout") || errorMessage.contains("timed out")) {
            handle = "timeout";
        } else {
            handle = "error";
        }
        state.addStep("httpRequestNode", nodeId, response.isSuccess() ? "success" : "error",
                "HTTP call finished with status " + status + " -> " + handle);
        if ("error".equals(handle)) {
            return NodeOutcome.fail(response.getErrorMessage() != null
                    ? response.getErrorMessage() : "HTTP request failed with status " + status);
        }
        return NodeOutcome.withHandles(handle);
    }

    NodeOutcome response(Map<String, Object> configuration, String nodeId, RunState state) {
        boolean hasError = state.vars.containsKey("_lastError");
        Object template = hasError && configuration.containsKey("errorTemplate")
                ? configuration.get("errorTemplate")
                : configuration.get("responseTemplate");
        Object resolved = template != null ? resolveTemplate(template, state.vars) : state.exportVars();
        Map<String, Object> result = new HashMap<>();
        result.put("success", true);
        result.put("response", resolved);
        result.put("isResponseNode", true);
        state.vars.put(nodeId, result);
        state.finalResponse = resolved;
        state.addStep("responseNode", nodeId, "success", "Response prepared");
        return NodeOutcome.ok();
    }

    NodeOutcome event(Map<String, Object> data, String nodeId, RunState state) {
        Map<String, Object> result = services.eventNodeService.handleEventNode(data, nodeVariables(state));
        if (Boolean.FALSE.equals(result.get("success"))) {
            return NodeOutcome.fail(asString(result.get("error")));
        }
        state.vars.put(nodeId, result);
        Object reached = result.get("recipientCount");
        state.addStep("eventNode", nodeId, "success",
                "Event created: " + result.getOrDefault("eventId", "n/a")
                        + (reached != null ? " (" + reached + " recipient(s))" : ""));
        return NodeOutcome.ok();
    }

    /** Publishes the payload template (or all variables) to Kafka/ActiveMQ. */
    NodeOutcome queue(Map<String, Object> configuration, String nodeId, RunState state) {
        String brokerType = asString(configuration.getOrDefault("brokerType", "kafka"));
        String destination = interpolate(asString(configuration.get("destination")), state.vars);
        String key = configuration.get("messageKey") != null
                ? interpolate(asString(configuration.get("messageKey")), state.vars) : null;
        Object payloadTemplate = configuration.get("payload");
        Object payload = payloadTemplate != null
                ? resolveTemplate(payloadTemplate, state.vars)
                : json.sanitize(state.exportVars());

        Map<String, Object> result = services.queueNodeService.publish(brokerType, destination, key, payload);
        if (Boolean.FALSE.equals(result.get("success"))) {
            return NodeOutcome.fail(asString(result.get("error")));
        }
        state.vars.put(nodeId, result);
        state.addStep("queueNode", nodeId, "success", "Message sent to " + brokerType + " '" + destination + "'");
        return NodeOutcome.ok();
    }

    NodeOutcome connector(Map<String, Object> configuration, String nodeId, RunState state) {
        var result = services.connectorNodeService.execute(configuration, nodeVariables(state), state.dryRun);
        state.vars.put(nodeId, result);
        if (state.dryRun) {
            state.plannedChanges.add(Map.of("nodeId", nodeId, "nodeType", "connectorNode", "wouldDo", result.get("wouldDo")));
        }
        state.addStep("connectorNode", nodeId, state.dryRun ? "simulated" : "success", "Connector " + result.get("operation"));
        return NodeOutcome.ok();
    }

    /** Sets or clears one tenant or alias property (ADMIN only); a dry run checks but writes nothing. */
    NodeOutcome tenantProperty(Map<String, Object> configuration, String nodeId, RunState state) {
        if (services.tenantPropertyNodeService == null) {
            return NodeOutcome.fail("Tenant properties are not available");
        }
        Map<String, Object> flow = new HashMap<>();
        for (String k : List.of("workflowId", "workflowName", "workflowVersion")) {
            if (state.context.get(k) != null) flow.put(k, state.context.get(k));
        }
        Map<String, Object> result;
        try {
            result = services.tenantPropertyNodeService.execute(configuration, nodeVariables(state), nodeId, state.dryRun, flow);
        } catch (IllegalArgumentException | AccessDeniedException e) {
            return NodeOutcome.fail(e.getMessage());
        }
        state.vars.put(nodeId, result);
        if (state.dryRun) {
            state.plannedChanges.add(Map.of("nodeId", nodeId, "nodeType", "tenantPropertyNode", "wouldDo", result.get("wouldDo")));
        }
        state.addStep("tenantPropertyNode", nodeId, state.dryRun ? "simulated" : "success",
                "Tenant property " + result.get("property") + " on " + result.get("targetType") + " " + result.get("target")
                        + (Boolean.TRUE.equals(result.get("changed")) ? "" : " (unchanged)"));
        return NodeOutcome.ok();
    }

    /** Adds, changes or ends a list entry as the person the run acts for; a dry run only says what it would do. */
    NodeOutcome listEntry(Map<String, Object> configuration, String nodeId, RunState state) {
        if (services.listEntryNodeService == null) {
            return NodeOutcome.fail("Lists are not available");
        }
        Map<String, Object> flow = new HashMap<>();
        for (String k : List.of("workflowId", "workflowName", "workflowVersion")) {
            if (state.context.get(k) != null) flow.put(k, state.context.get(k));
        }
        Map<String, Object> result;
        try {
            result = services.listEntryNodeService.execute(configuration, nodeVariables(state), state.dryRun, flow);
        } catch (IllegalArgumentException | AccessDeniedException e) {
            return NodeOutcome.fail(e.getMessage());
        } catch (RuntimeException e) {
            return NodeOutcome.fail("List entry not written: " + e.getMessage());
        }
        state.vars.put(nodeId, result);
        if (state.dryRun) {
            state.plannedChanges.add(Map.of("nodeId", nodeId, "nodeType", "listEntryNode", "wouldDo", result.get("wouldDo")));
        }
        state.addStep("listEntryNode", nodeId, state.dryRun ? "simulated" : "success",
                state.dryRun ? String.valueOf(result.get("wouldDo"))
                        : "List " + result.get("list") + ": entry " + result.get("entryId") + " " + result.get("operation"));
        return NodeOutcome.ok();
    }

    /** Variables plus context plus the original input, as the node services expect them. */
    private static Map<String, Object> nodeVariables(RunState state) {
        Map<String, Object> variables = new HashMap<>(state.vars);
        variables.putAll(state.context);
        variables.put("input", state.input);
        return variables;
    }
}

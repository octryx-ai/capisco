package ai.octryx.capisco.workflow.engine;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.asString;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.interpolate;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.valueFromPath;
import static ai.octryx.capisco.workflow.engine.NodeOutcome.DEFAULT_HANDLE;

/** Data shaping and safeguard nodes: mapping, upsert, idempotency and compensation registration. */
final class DataNodes {

    private final EngineServices services;

    DataNodes(GraphRunner runner) {
        this.services = runner.services;
    }

    /** Builds an object field by field: target, source (variable or dotted path) and a default. */
    @SuppressWarnings("unchecked")
    NodeOutcome mapping(Map<String, Object> configuration, String nodeId, RunState state) {
        Object raw = configuration.get("mappings");
        if (!(raw instanceof List)) {
            return NodeOutcome.fail("Mapping node: 'mappings' is missing - without a mapping there is nothing to map");
        }
        String targetVariable = asString(configuration.getOrDefault("targetVariable", "mapped"));
        Map<String, Object> target = new LinkedHashMap<>();
        List<String> fallbackUsed = new ArrayList<>();

        for (Object entry : (List<Object>) raw) {
            if (!(entry instanceof Map)) continue;
            Map<String, Object> row = (Map<String, Object>) entry;
            String targetField = asString(row.get("target"));
            if (targetField == null || targetField.isBlank()) continue;

            Object value = null;
            String source = asString(row.get("source"));
            if (source != null && !source.isBlank()) {
                value = valueFromPath(source, state.vars);
            }
            if (value == null || (value instanceof String str && str.isBlank())) {
                if (source != null && !source.isBlank()) {
                    fallbackUsed.add(targetField + " (" + source + ")");
                }
                Object replacement = row.get("default");
                value = replacement instanceof String text ? interpolate(text, state.vars) : replacement;
            }
            target.put(targetField, value);
        }

        state.vars.put(targetVariable, target);
        state.vars.put(nodeId, target);
        // An empty named source is usually a path typo, so the fallback use is logged.
        String message = target.size() + " field(s) mapped to '" + targetVariable + "'";
        if (!fallbackUsed.isEmpty()) {
            message += "; source without a value, fallback used: " + String.join(", ", fallbackUsed);
        }
        state.addStep("mappingNode", nodeId, "success", message);
        return NodeOutcome.ok();
    }

    NodeOutcome upsert(Map<String, Object> configuration, String nodeId, RunState state) {
        if (services.upsertNodeService == null) {
            return NodeOutcome.fail("Upsert is not available");
        }
        Map<String, Object> result = services.upsertNodeService.execute(configuration, state.vars);
        state.vars.put(nodeId, result);
        if (Boolean.FALSE.equals(result.get("success"))) {
            return NodeOutcome.fail(String.valueOf(result.get("error")));
        }
        state.addStep("upsertNode", nodeId, "success",
                "insert".equals(result.get("operation"))
                        ? "New record created"
                        : "Existing record updated (" + result.get("updateCount") + " row(s))");
        return NodeOutcome.ok();
    }

    /**
     * Lets an operation through once per key (template) and scope (default: workflow name).
     * A repeat continues at "duplicate"; a dry run only peeks and records nothing.
     */
    NodeOutcome idempotency(Map<String, Object> configuration, String nodeId, RunState state) {
        if (services.idempotencyService == null) {
            return NodeOutcome.fail("Idempotency is not available");
        }
        String key = interpolate(asString(configuration.get("key")), state.vars);
        if (key == null || key.isBlank()) {
            return NodeOutcome.fail("Idempotency node: 'key' is missing - without a key there is nothing to tell apart");
        }
        String scope = interpolate(asString(configuration.getOrDefault("scope", "")), state.vars);
        if (scope == null || scope.isBlank()) {
            scope = String.valueOf(state.context.getOrDefault("workflowName", "default"));
        }
        String note = interpolate(asString(configuration.getOrDefault("note", "")), state.vars);

        Map<String, Object> result = state.dryRun
                ? services.idempotencyService.peek(scope, key)
                : services.idempotencyService.remember(scope, key, note);
        state.vars.put(nodeId, result);
        boolean firstTime = Boolean.TRUE.equals(result.get("firstTime"));
        if (state.dryRun && firstTime) {
            state.plannedChanges.add(Map.of("nodeId", nodeId, "nodeType", "idempotencyNode",
                    "wouldDo", "Idempotency: record key '" + key + "' in scope '" + scope + "'"));
        }
        state.addStep("idempotencyNode", nodeId, state.dryRun ? "simulated" : "success", firstTime
                ? "New operation '" + key + "' - processing is running"
                : "Operation '" + key + "' has already been processed (since " + result.get("firstSeenAt") + ") - skipped");
        return NodeOutcome.withHandles(firstTime ? DEFAULT_HANDLE : "duplicate");
    }

    /** Registers a cleanup (nodeType + configuration) that runs at the end of the flow, on success and failure. */
    @SuppressWarnings("unchecked")
    NodeOutcome compensation(Map<String, Object> configuration, String nodeId, RunState state) {
        Object targetType = configuration.get("nodeType");
        if (targetType == null || String.valueOf(targetType).isBlank()) {
            return NodeOutcome.fail("Compensation node: 'nodeType' is missing - without a target node there is nothing to undo");
        }
        Map<String, Object> entry = new HashMap<>();
        entry.put("nodeType", String.valueOf(targetType));
        entry.put("configuration", configuration.get("configuration") instanceof Map
                ? new HashMap<>((Map<String, Object>) configuration.get("configuration"))
                : new HashMap<String, Object>());
        entry.put("label", configuration.getOrDefault("label", "Aufraeumen (" + targetType + ")"));
        entry.put("registeredBy", nodeId);
        state.cleanups.push(entry);
        state.addStep("compensationNode", nodeId, "success", "Cleanup action registered: " + entry.get("label"));
        return NodeOutcome.ok();
    }
}

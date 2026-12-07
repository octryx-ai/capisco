package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.workflow.service.WorkflowValueResolver;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;

import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.asString;

/** Dry run: reading steps run for real, writing steps are only recorded as planned changes. */
final class DryRunPlanner {

    private final EngineServices services;

    DryRunPlanner(EngineServices services) {
        this.services = services;
    }

    /** Outcome replacing the real execution of a writing node, or null when the node may run. */
    NodeOutcome intercept(String type, String nodeId, Map<String, Object> configuration, RunState state) {
        String intent = sideEffect(type, configuration, state);
        if (intent == null) {
            return null;
        }
        // A writing query whose result is needed (mode=read) runs and is rolled back.
        boolean resultNeeded = "dataQueryNode".equals(type)
                && (configuration.get("mode") == null
                    || !"write".equalsIgnoreCase(String.valueOf(configuration.get("mode"))));
        if (resultNeeded) {
            Map<String, Object> withDiscard = new HashMap<>(configuration);
            withDiscard.put("_dryRunDiscard", true);
            state.vars.put(nodeId, services.dataQueryNodeService.execute(withDiscard, state.vars));
            plan(state, nodeId, type, intent);
            state.addStep(type, nodeId, "simulated", "Dry run - executed and discarded: " + intent);
            return NodeOutcome.ok();
        }
        return simulate(type, nodeId, intent, state);
    }

    /** What the node would change, or null when it only reads. */
    private static String sideEffect(String type, Map<String, Object> configuration, RunState state) {
        switch (type) {
            case "dataQueryNode":
                return dataQueryIntent(configuration, state);
            case "upsertNode":
                return "Upsert into table " + asString(configuration.get("table"));
            case "lockNode":
                return "Lock on " + asString(configuration.get("table"));
            case "auditNode":
                return "Audit record: " + asString(configuration.get("action")) + " "
                        + asString(configuration.get("entityType"));
            case "queueNode":
                return "Message to " + asString(configuration.get("destination") != null
                        ? configuration.get("destination") : configuration.get("queueName"));
            case "keyValueNode": {
                Object operation = configuration.get("operation");
                String op = operation == null ? "" : String.valueOf(operation).toUpperCase();
                boolean reads = op.isEmpty() || op.startsWith("GET") || op.startsWith("QUERY")
                        || op.startsWith("SCAN") || op.startsWith("READ");
                return reads ? null : "Key-Value " + op + " to " + asString(configuration.get("table"));
            }
            case "httpRequestNode": {
                String httpMethod = configuration.get("method") == null
                        ? "GET" : String.valueOf(configuration.get("method")).toUpperCase();
                if ("GET".equals(httpMethod) || "HEAD".equals(httpMethod)) return null;
                return httpMethod + " to " + asString(configuration.get("url"));
            }
            default:
                return null;
        }
    }

    /** Write mode or a writing first SQL keyword (e.g. UPDATE ... RETURNING on "read") counts as writing. */
    private static String dataQueryIntent(Map<String, Object> configuration, RunState state) {
        String sql = asString(configuration.get("query"));
        Object mode = configuration.get("mode");
        boolean asWrite = mode != null && "write".equalsIgnoreCase(String.valueOf(mode));
        if (!asWrite && sql != null) {
            String start = sql.replaceAll("^[\\s(]+", "").toUpperCase();
            asWrite = start.startsWith("INSERT") || start.startsWith("UPDATE")
                    || start.startsWith("DELETE") || start.startsWith("MERGE")
                    || start.startsWith("TRUNCATE") || start.startsWith("DROP")
                    || start.startsWith("ALTER") || start.startsWith("CREATE");
        }
        if (!asWrite) {
            return null;
        }
        String preview = sql;
        if (configuration.get("identifiers") instanceof Map<?, ?> identifier) {
            for (Map.Entry<?, ?> e : identifier.entrySet()) {
                Object value = WorkflowValueResolver.resolve(e.getValue(), state.vars);
                preview = preview.replace("#{" + e.getKey() + "}", String.valueOf(value));
            }
        }
        return "SQL: " + WorkflowValueResolver.interpolate(preview, state.vars);
    }

    /** Skips the step with a success-like result (one affected row) so the whole path is shown. */
    private static NodeOutcome simulate(String type, String nodeId, String intent, RunState state) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("simulated", true);
        result.put("wouldDo", intent);
        result.put("updateCount", 1);
        result.put("changed", true);
        result.put("rowCount", 0);
        state.vars.put(nodeId, result);
        plan(state, nodeId, type, intent);
        state.addStep(type, nodeId, "simulated", "Dry run - not executed: " + intent);
        return NodeOutcome.ok();
    }

    private static void plan(RunState state, String nodeId, String type, String intent) {
        Map<String, Object> note = new LinkedHashMap<>();
        note.put("nodeId", nodeId);
        note.put("nodeType", type);
        note.put("wouldDo", intent);
        state.plannedChanges.add(note);
    }
}

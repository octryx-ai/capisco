package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.asString;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.nodeType;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toInt;
import static ai.octryx.capisco.workflow.engine.NodeOutcome.DEFAULT_HANDLE;

/** Traverses the graph: node queue, retries, error and dead-letter routing, pauses and compensations. */
final class GraphRunner {

    private static final Logger logger = LoggerFactory.getLogger(GraphRunner.class);

    /** Safety cap for the number of node executions in a single run. */
    private static final int MAX_STEPS = 5000;

    final EngineServices services;
    final EngineJson json;
    final ConditionEvaluator conditions;
    private final NodeDispatcher dispatcher;
    private final DryRunPlanner dryRun;

    GraphRunner(EngineServices services) {
        this.services = services;
        this.json = new EngineJson(services.objectMapper);
        this.conditions = new ConditionEvaluator(services.scriptExecutionService);
        this.dispatcher = new NodeDispatcher(this);
        this.dryRun = new DryRunPlanner(services);
    }

    Map<String, Object> execute(List<Map<String, Object>> nodes, List<Map<String, Object>> edges,
                                Map<String, Object> input, Map<String, Object> context) {
        GraphIndex graph = new GraphIndex(nodes, edges);
        Map<String, Object> startNode = graph.findByType("startNode");
        if (startNode == null) {
            return EngineResults.failed("No start node found in workflow", new ArrayList<>());
        }
        RunState state = new RunState(input, context);
        state.queue.add((String) startNode.get("id"));
        return run(graph, state);
    }

    Map<String, Object> resumeFromSuspension(List<Map<String, Object>> nodes, List<Map<String, Object>> edges,
                                             String nodeId, String handle, Map<String, Object> contextData) {
        Map<String, Object>[] restored = EngineJson.restoreSuspensionContext(contextData);
        GraphIndex graph = new GraphIndex(nodes, edges);
        RunState state = new RunState(restored[0], restored[1]);
        state.vars.putAll(restored[2]);
        String effectiveHandle = handle != null ? handle : DEFAULT_HANDLE;
        List<Map<String, Object>> nextEdges = graph.outgoing(nodeId, effectiveHandle);
        state.addStep("resume", nodeId, "success", "Workflow resumed via handle '" + effectiveHandle + "'");
        if (nextEdges.isEmpty()) {
            logger.info("Resume of node {} via handle '{}': no outgoing edges, workflow ends", nodeId, effectiveHandle);
            return EngineResults.completed(state);
        }
        state.enqueueTargets(nextEdges);
        return run(graph, state);
    }

    Map<String, Object> run(GraphIndex graph, RunState state) {
        long startedAt = System.currentTimeMillis();
        try {
            while (!state.queue.isEmpty()) {
                if (++state.steps > MAX_STEPS) {
                    runCleanups(graph, state);
                    return EngineResults.failed("Maximum number of execution steps exceeded (" + MAX_STEPS + ")", state.path);
                }
                String pendingId = state.queue.poll();
                Map<String, Object> node = graph.node(pendingId);
                if (node == null) {
                    state.addStep("unknown", pendingId, "error", "Referenced node not found in workflow");
                    continue;
                }
                NodeOutcome outcome = executeNode(node, graph, state);
                boolean retriesExhausted = false;
                if (!outcome.success && !outcome.suspended) {
                    int retries = toInt(configurationOf(node).getOrDefault("retryAttempts", 0));
                    outcome = retry(node, graph, state, outcome, retries);
                    retriesExhausted = retries > 0 && !outcome.success && !outcome.suspended;
                }

                if (outcome.suspended) {
                    // Nothing is cleaned up on a pause, but open compensations do not survive it.
                    if (!state.cleanups.isEmpty()) {
                        logger.warn("Workflow paused with {} open compensations - these are lost on resume",
                                state.cleanups.size());
                        state.addStep("compensation", pendingId, "warning",
                                state.cleanups.size() + " compensation(s) open: not transferable across a pause");
                    }
                    return EngineResults.paused(state, pendingId, outcome, startedAt);
                }

                String nodeId = (String) node.get("id");
                if (!outcome.success) {
                    if (routeFailure(node, nodeId, graph, state, outcome, retriesExhausted)) {
                        continue;
                    }
                    state.addStep(nodeType(node), nodeId, "error", "Error: " + outcome.error);
                    runCleanups(graph, state);
                    return EngineResults.failed(outcome.error, state.path, state.exportVars());
                }

                EngineResults.attachStepDetails(state, nodeId, outcome);
                for (String handle : outcome.handles) {
                    state.enqueueTargets(graph.outgoing(nodeId, handle));
                }
            }
            runCleanups(graph, state);
            Map<String, Object> result = EngineResults.completed(state);
            result.put("executionTimeMs", System.currentTimeMillis() - startedAt);
            return result;
        } catch (Exception e) {
            logger.error("Workflow execution failed: {}", e.getMessage(), e);
            try {
                runCleanups(graph, state);
            } catch (Exception cleanupError) {
                logger.error("Compensation after abort failed: {}", cleanupError.getMessage());
            }
            return EngineResults.failed(e.getMessage(), state.path, state.exportVars());
        }
    }

    /**
     * Retries a failed node: retryAttempts, retryDelayMs (default 1000), retryBackoff fixed|exponential with
     * retryBackoffFactor (default 2), capped by retryMaxDelayMs and 30 s.
     */
    private NodeOutcome retry(Map<String, Object> node, GraphIndex graph, RunState state,
                              NodeOutcome outcome, int retries) {
        Map<String, Object> cfg = configurationOf(node);
        long retryDelay = Math.max(0, toInt(cfg.getOrDefault("retryDelayMs", 1000)));
        boolean exponential = "exponential".equalsIgnoreCase(String.valueOf(cfg.getOrDefault("retryBackoff", "fixed")));
        double factor = Math.max(1.0, toInt(cfg.getOrDefault("retryBackoffFactor", 2)));
        long maxDelay = Math.max(0, toInt(cfg.getOrDefault("retryMaxDelayMs", 30_000)));
        String nodeId = (String) node.get("id");

        long currentInterval = retryDelay;
        for (int attempt = 1; attempt <= retries && !outcome.success && !outcome.suspended; attempt++) {
            long delay = Math.min(currentInterval, Math.min(maxDelay, 30_000));
            state.addStep(nodeType(node), nodeId, "running",
                    "Retry " + attempt + "/" + retries + " in " + delay + " ms after error: " + outcome.error);
            try {
                Thread.sleep(delay);
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                break;
            }
            outcome = executeNode(node, graph, state);
            if (exponential) {
                currentInterval = (long) Math.min(currentInterval * factor, maxDelay);
            }
        }
        return outcome;
    }

    /** Follows a "deadLetter" (after exhausted retries) or "error" edge; false when neither exists. */
    private boolean routeFailure(Map<String, Object> node, String nodeId, GraphIndex graph, RunState state,
                                 NodeOutcome outcome, boolean retriesExhausted) {
        String error = outcome.error != null ? outcome.error : "Unknown error";
        if (retriesExhausted) {
            List<Map<String, Object>> deadLetter = graph.outgoing(nodeId, "deadLetter");
            if (!deadLetter.isEmpty()) {
                state.vars.put("_lastError", error);
                state.vars.put("_lastErrorNodeId", nodeId);
                state.addStep(nodeType(node), nodeId, "error",
                        "Retries exhausted - continuing over the dead-letter exit: " + outcome.error);
                state.enqueueTargets(deadLetter);
                return true;
            }
        }
        List<Map<String, Object>> errorEdges = graph.outgoing(nodeId, "error");
        state.vars.put("_lastError", error);
        state.vars.put("_lastErrorNodeId", nodeId);
        if (errorEdges.isEmpty()) {
            return false;
        }
        state.addStep(nodeType(node), nodeId, "error", "Error routed to error path: " + outcome.error);
        state.enqueueTargets(errorEdges);
        return true;
    }

    @SuppressWarnings("unchecked")
    NodeOutcome executeNode(Map<String, Object> node, GraphIndex graph, RunState state) {
        String nodeId = (String) node.get("id");
        String type = nodeType(node);
        Map<String, Object> data = node.get("data") instanceof Map ? (Map<String, Object>) node.get("data") : new HashMap<>();
        Map<String, Object> configuration = data.get("configuration") instanceof Map
                ? (Map<String, Object>) data.get("configuration") : new HashMap<>();

        state.context.put("currentNodeId", nodeId);
        state.addStep(type, nodeId, "running", "Processing node");
        logger.debug("Executing node {} of type {}", nodeId, type);

        // Flow and node as origin, so the query monitor can name the slow step.
        QueryMonitorService.setOrigin("WORKFLOW",
                asString(state.context.getOrDefault("workflowName", "?"))
                        + " v" + state.context.getOrDefault("workflowVersion", "?")
                        + " / " + nodeId);

        if (state.dryRun) {
            NodeOutcome simulated = dryRun.intercept(type, nodeId, configuration, state);
            if (simulated != null) {
                return simulated;
            }
        }
        try {
            NodeOutcome outcome = dispatcher.dispatch(node, data, configuration, nodeId, type, graph, state);
            state.aliasResult(nodeId, data);
            return outcome;
        } catch (Exception e) {
            logger.error("Error executing node {} ({}): {}", nodeId, type, e.getMessage(), e);
            return NodeOutcome.fail("Node " + nodeId + " (" + type + ") failed: " + e.getMessage());
        }
    }

    /** Runs registered compensations last-first at every end of the flow; one failure does not stop the rest. */
    void runCleanups(GraphIndex graph, RunState state) {
        while (!state.cleanups.isEmpty()) {
            Map<String, Object> entry = state.cleanups.pop();
            String label = String.valueOf(entry.get("label"));
            String nodeId = "cleanup:" + entry.get("registeredBy");
            try {
                NodeOutcome result = executeNode(
                        pseudoNode(nodeId, entry.get("nodeType"), entry.get("configuration")), graph, state);
                state.addStep("compensation", nodeId,
                        result.success ? "success" : "error",
                        (result.success ? "Cleaned up: " : "Cleanup failed: ") + label
                                + (result.success ? "" : " - " + result.error));
            } catch (Exception e) {
                logger.error("Cleanup action '{}' failed: {}", label, e.getMessage());
                state.addStep("compensation", nodeId, "error", "Cleanup failed: " + label + " - " + e.getMessage());
            }
        }
    }

    /** A node built at runtime, e.g. for compensations or a batch source. */
    static Map<String, Object> pseudoNode(String id, Object type, Object configuration) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("configuration", configuration);
        Map<String, Object> node = new HashMap<>();
        node.put("id", id);
        node.put("type", type);
        node.put("data", payload);
        return node;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> configurationOf(Map<String, Object> node) {
        Map<String, Object> data = node.get("data") instanceof Map ? (Map<String, Object>) node.get("data") : Map.of();
        return data.get("configuration") instanceof Map ? (Map<String, Object>) data.get("configuration") : Map.of();
    }
}

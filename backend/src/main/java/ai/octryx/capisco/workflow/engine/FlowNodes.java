package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.model.WorkflowVersion;
import ai.octryx.capisco.workflow.service.RoleAuthorizationService;
import org.springframework.security.concurrent.DelegatingSecurityContextCallable;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static ai.octryx.capisco.workflow.engine.EngineResults.STATUS_PAUSED;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.asString;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.firstNonNull;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.interpolate;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toInt;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toLong;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.valueFromPath;

/** Branching nodes: conditions, authorization, parallel branches, subflows and error handlers. */
final class FlowNodes {

    private static final int MAX_SUBFLOW_DEPTH = 5;

    private final GraphRunner runner;
    private final EngineServices services;

    FlowNodes(GraphRunner runner) {
        this.runner = runner;
        this.services = runner.services;
    }

    @SuppressWarnings("unchecked")
    NodeOutcome conditional(Map<String, Object> configuration, String nodeId, RunState state) {
        List<Map<String, Object>> branches = configuration.get("branches") instanceof List
                ? (List<Map<String, Object>>) configuration.get("branches") : List.of();
        for (int i = 0; i < branches.size(); i++) {
            String condition = asString(branches.get(i).get("condition"));
            if (condition != null && runner.conditions.evaluate(condition, state.vars)) {
                state.addStep("conditionalNode", nodeId, "success",
                        "Condition matched: branch " + i + " (" + condition + ")");
                state.vars.put(nodeId, Map.of("matchedBranch", i, "condition", condition));
                return NodeOutcome.withHandles("branch-" + i);
            }
        }
        state.addStep("conditionalNode", nodeId, "success", "No condition matched - following else path");
        state.vars.put(nodeId, Map.of("matchedBranch", -1));
        return NodeOutcome.withHandles("else");
    }

    @SuppressWarnings("unchecked")
    NodeOutcome authorization(Map<String, Object> configuration, String nodeId, RunState state) {
        String username = asString(state.context.get("username"));
        List<String> userRoles = state.context.get("userRoles") instanceof List
                ? (List<String>) state.context.get("userRoles") : List.of();
        if (username == null) {
            return NodeOutcome.fail("User context information missing for authorization node");
        }
        RoleAuthorizationService.AuthorizationResult auth =
                services.roleAuthorizationService.checkAuthorization(username, userRoles, configuration);
        Map<String, Object> result = new HashMap<>();
        result.put("success", true);
        result.put("authorized", auth.isAuthorized());
        // The editor's "Custom Denied Message" replaces the technical reason for the people who see the answer.
        String custom = configuration.get("customResponses") instanceof Map<?, ?> responses
                ? asString(responses.get("denied")) : null;
        String message = !auth.isAuthorized() && custom != null && !custom.isBlank() ? custom.strip() : auth.getMessage();
        result.put("message", message);
        if (!auth.isAuthorized()) {
            result.put("errorCode", auth.getErrorCode());
        }
        state.vars.put(nodeId, result);
        state.addStep("authorizationNode", nodeId, "success",
                auth.isAuthorized() ? "Authorized" : "Denied: " + message);
        return NodeOutcome.withHandles(auth.isAuthorized() ? "authorized" : "denied");
    }

    /**
     * Runs the "branch" edges concurrently (at most maxConcurrency) and continues at "joined".
     * Each branch works on its own copy of the variables; its changes are reported per branch.
     */
    NodeOutcome parallel(Map<String, Object> configuration, GraphIndex graph, String nodeId, RunState state) {
        List<Map<String, Object>> branchEdges = graph.outgoing(nodeId, "branch");
        if (branchEdges.isEmpty()) {
            return NodeOutcome.fail("The parallel step '" + nodeId + "' has no branches: "
                    + "the edges to the concurrent paths need the marker 'branch'");
        }
        int limit = Math.max(1, toInt(configuration.getOrDefault("maxConcurrency", 4)));
        int concurrently = Math.min(limit, branchEdges.size());

        List<Map<String, Object>> results = Collections.synchronizedList(new ArrayList<>());
        List<RunState> states = new ArrayList<>();
        List<String> errors = Collections.synchronizedList(new ArrayList<>());

        ExecutorService executor = Executors.newFixedThreadPool(concurrently);
        try {
            List<Future<?>> runs = new ArrayList<>();
            for (int i = 0; i < branchEdges.size(); i++) {
                final int number = i;
                final Map<String, Object> edge = branchEdges.get(i);
                final RunState branch = state.childForBranch();
                states.add(branch);
                final Map<String, Object> before = new HashMap<>(branch.vars);
                // Branches act as the run's user, like the step that forks them.
                runs.add(executor.submit(new DelegatingSecurityContextCallable<Void>(() -> {
                    branch.queue.add((String) edge.get("target"));
                    results.add(runBranch(graph, branch, number, edge, before, errors));
                    return null;
                })));
            }
            for (Future<?> run : runs) {
                try {
                    run.get();
                } catch (Exception e) {
                    errors.add("Branch aborted: " + e.getMessage());
                }
            }
        } finally {
            executor.shutdownNow();
        }

        // Fixed branch order, so the log is comparable between runs.
        for (RunState branch : states) {
            state.path.addAll(branch.path);
            state.steps = Math.max(state.steps, branch.steps);
        }
        results.sort(Comparator.comparingInt(m -> toInt(m.get("branch"))));

        Map<String, Object> output = new LinkedHashMap<>();
        output.put("success", errors.isEmpty());
        output.put("branchCount", branchEdges.size());
        output.put("maxConcurrency", concurrently);
        output.put("branches", results);
        state.vars.put(nodeId, output);

        if (!errors.isEmpty()) {
            state.addStep("parallelNode", nodeId, "error",
                    branchEdges.size() + " branches, " + errors.size() + " failed");
            return NodeOutcome.fail(String.join("; ", errors));
        }
        state.addStep("parallelNode", nodeId, "success",
                branchEdges.size() + " branches ran concurrently (max " + concurrently + ")");
        return NodeOutcome.withHandles("joined");
    }

    private Map<String, Object> runBranch(GraphIndex graph, RunState branch, int number, Map<String, Object> edge,
                                          Map<String, Object> before, List<String> errors) {
        Map<String, Object> run = runner.run(graph, branch);
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("branch", number);
        entry.put("target", edge.get("target"));
        if (STATUS_PAUSED.equals(run.get("status"))) {
            errors.add("Branch " + number + " pauses; pausing steps "
                    + "(wait, approval, timer) are not possible inside parallel branches");
            entry.put("success", false);
        } else if (Boolean.FALSE.equals(run.get("success"))) {
            errors.add("Branch " + number + " (" + edge.get("target") + "): " + run.get("error"));
            entry.put("success", false);
            entry.put("error", run.get("error"));
        } else {
            entry.put("success", true);
            entry.put("changed", EngineResults.iterationResult(before, branch.vars));
        }
        return entry;
    }

    /** A sub-workflow named inside the parent's workspace: its own workflow first, then a Global one. */
    private Workflow subflowByName(String name, RunState state) {
        Long parentId = toLong(state.context.get("workflowId"));
        Long workspace = parentId == null ? null
                : services.workflowRepository.findById(parentId).map(Workflow::getWorkspaceId).orElse(null);
        java.util.List<Workflow> named = services.workflowRepository.findAllByName(name);
        return named.stream().filter(w -> java.util.Objects.equals(w.getWorkspaceId(), workspace)).findFirst()
                .or(() -> named.stream().filter(w -> w.getWorkspaceId() == null).findFirst())
                .orElse(null);
    }

    NodeOutcome subflow(Map<String, Object> configuration, String nodeId, RunState state) {
        int depth = toInt(state.context.getOrDefault("_subflowDepth", 0));
        if (depth >= MAX_SUBFLOW_DEPTH) {
            return NodeOutcome.fail("Maximum subflow nesting depth exceeded (" + MAX_SUBFLOW_DEPTH + ")");
        }
        // The editor's picker keeps the chosen workflow as selectedWorkflow {id, name}.
        Map<?, ?> picked = configuration.get("selectedWorkflow") instanceof Map<?, ?> m ? m : Map.of();
        Long workflowId = toLong(firstNonNull(configuration.get("workflowId"), configuration.get("subflowId"), picked.get("id")));
        String workflowName = asString(firstNonNull(configuration.get("workflowName"), picked.get("name")));

        Workflow workflow = null;
        if (workflowId != null) {
            workflow = services.workflowRepository.findById(workflowId).orElse(null);
        } else if (workflowName != null) {
            workflow = subflowByName(workflowName, state);
        }
        if (workflow == null) {
            return NodeOutcome.fail("Subflow workflow not found ("
                    + (workflowId != null ? "id=" + workflowId : "name=" + workflowName) + ")");
        }
        WorkflowVersion version = services.versionRepository
                .findByWorkflowIdAndVersion(workflow.getId(), workflow.getCurrentVersion())
                .orElse(null);
        if (version == null) {
            return NodeOutcome.fail("No published version found for subflow '" + workflow.getName() + "'");
        }

        Map<String, Object> subContext = new HashMap<>(state.context);
        subContext.put("workflowId", workflow.getId());
        subContext.put("workflowVersion", version.getVersion());
        subContext.put("_subflowDepth", depth + 1);

        Map<String, Object> subResult = runner.execute(
                runner.json.parseNodeList(version.getNodesData()),
                runner.json.parseNodeList(version.getEdgesData()),
                subflowInput(configuration.get("inputMapping"), state), subContext);

        state.vars.put(nodeId, subResult);
        if (STATUS_PAUSED.equals(subResult.get("status"))) {
            return NodeOutcome.fail("Subflow '" + workflow.getName() + "' paused - pausing subflows are not supported");
        }
        boolean success = Boolean.TRUE.equals(subResult.get("success"));
        state.addStep("subflowNode", nodeId, success ? "success" : "error",
                "Subflow '" + workflow.getName() + "' " + (success ? "completed" : "failed"));
        if (success) {
            if (subResult.get("output") instanceof Map<?, ?> subOutput) {
                state.vars.put(nodeId + "_output", subOutput);
            }
            return NodeOutcome.withHandles("success");
        }
        return NodeOutcome.fail(asString(subResult.getOrDefault("error", "Subflow failed")));
    }

    /**
     * Without "inputMapping" the child sees all parent variables; with it, exactly the mapped fields.
     * A single placeholder keeps its type, other text is interpolated, and a dry run stays a dry run.
     */
    @SuppressWarnings("unchecked")
    private static Map<String, Object> subflowInput(Object mapping, RunState state) {
        if (!(mapping instanceof Map) || ((Map<String, Object>) mapping).isEmpty()) {
            return new HashMap<>(state.vars);
        }
        Map<String, Object> input = new HashMap<>();
        for (Map.Entry<String, Object> entry : ((Map<String, Object>) mapping).entrySet()) {
            Object value = entry.getValue();
            if (value instanceof String text) {
                String trimmed = text.trim();
                boolean single = trimmed.startsWith("${") && trimmed.endsWith("}") && trimmed.indexOf("${", 2) < 0;
                value = single ? valueFromPath(trimmed, state.vars) : interpolate(text, state.vars);
            }
            input.put(entry.getKey(), value);
        }
        if (state.dryRun) {
            input.put("_dryRun", true);
        }
        return input;
    }

    NodeOutcome errorHandler(Map<String, Object> configuration, String nodeId, RunState state) {
        Object lastError = state.vars.get("_lastError");
        String action = String.valueOf(configuration.getOrDefault("action", "continue")).toLowerCase();
        Map<String, Object> result = new HashMap<>();
        result.put("handledError", lastError);
        result.put("action", action);
        state.vars.put(nodeId, result);

        boolean handled = !"fail".equals(action);
        if (handled) {
            state.vars.remove("_lastError");
            state.vars.remove("_lastErrorNodeId");
        }
        state.addStep("errorHandlerNode", nodeId, "success",
                handled ? "Error handled (" + action + ")" : "Error not handled - following unhandled path");
        return NodeOutcome.withHandles(handled ? "handled" : "unhandled");
    }
}

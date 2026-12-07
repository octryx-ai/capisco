package ai.octryx.capisco.workflow.engine;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.workflow.engine.EngineResults.STATUS_PAUSED;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.asString;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.firstNonNull;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.resolveValue;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toInt;

/** Nodes that run a body subgraph repeatedly: loops and paged batches. */
final class IterationNodes {

    private final GraphRunner runner;

    IterationNodes(GraphRunner runner) {
        this.runner = runner;
    }

    @SuppressWarnings("unchecked")
    NodeOutcome loop(Map<String, Object> configuration, String nodeId, GraphIndex graph, RunState state) {
        String loopType = String.valueOf(configuration.getOrDefault("loopType", "FOR_COUNT")).toUpperCase();
        String iterationVariable = String.valueOf(configuration.getOrDefault("iterationVariable", "i"));
        int maxIterations = toInt(configuration.getOrDefault("maxIterations", 1000));
        String breakCondition = asString(configuration.get("breakCondition"));

        List<Map<String, Object>> bodyEdges = graph.outgoing(nodeId, "loop-body");
        if (bodyEdges.isEmpty()) {
            // Without a body only the last item would reach the following nodes, reported as success.
            return NodeOutcome.fail("Schleife '" + nodeId + "' has no body: "
                    + "the edge to the first step of the loop needs the marker 'loop-body'");
        }

        List<Object> items = null;
        int count;
        switch (loopType) {
            case "FOR_EACH": {
                // "collection" (the editor also wrote "arrayVariable" before): a list, a map or a ${...} path to one.
                Object collection = resolveValue(firstNonNull(configuration.get("collection"),
                        configuration.get("arrayVariable")), state.vars);
                if (collection instanceof List) {
                    items = new ArrayList<>((List<Object>) collection);
                } else if (collection instanceof Map) {
                    items = new ArrayList<>(((Map<String, Object>) collection).entrySet().stream()
                            .map(e -> (Object) Map.of("key", e.getKey(), "value", e.getValue())).toList());
                } else if (collection != null) {
                    items = List.of(collection);
                } else {
                    items = List.of();
                }
                count = Math.min(items.size(), maxIterations);
                break;
            }
            case "FOR_RANGE": {
                int start = toInt(resolveValue(firstNonNull(configuration.get("rangeStart"), configuration.get("start"), 0), state.vars));
                int end = toInt(resolveValue(firstNonNull(configuration.get("rangeEnd"), configuration.get("end"), 0), state.vars));
                int stepSize = Math.max(1, toInt(resolveValue(firstNonNull(configuration.get("rangeStep"),
                        configuration.get("step"), 1), state.vars)));
                items = new ArrayList<>();
                for (int v = start; v <= end && items.size() < maxIterations; v += stepSize) {
                    items.add(v);
                }
                count = items.size();
                break;
            }
            case "WHILE":
            case "UNTIL":
                count = maxIterations;
                break;
            default:
                count = Math.min(toInt(resolveValue(configuration.getOrDefault("count",
                        configuration.getOrDefault("iterations", 1)), state.vars)), maxIterations);
        }

        String loopCondition = asString(configuration.get("condition"));
        List<Object> iterationResults = new ArrayList<>();
        int iterations = 0;
        boolean broken = false;
        for (int i = 0; i < count; i++) {
            if ("WHILE".equals(loopType)
                    && (loopCondition == null || !runner.conditions.evaluate(loopCondition, state.vars))) {
                break;
            }
            if ("UNTIL".equals(loopType)
                    && loopCondition != null && runner.conditions.evaluate(loopCondition, state.vars)) {
                break;
            }
            state.vars.put(iterationVariable, i);
            state.vars.put("loopIndex", i);
            if (items != null && i < items.size()) {
                state.vars.put("item", items.get(i));
                state.vars.put("currentItem", items.get(i));
                String itemVariable = asString(configuration.get("itemVariable"));
                if (itemVariable != null && !itemVariable.isBlank() && !"item".equals(itemVariable)) {
                    state.vars.put(itemVariable.strip(), items.get(i));
                }
            }

            Map<String, Object> before = new HashMap<>(state.vars);
            Map<String, Object> bodyResult = runBody(graph, state, bodyEdges);
            if (STATUS_PAUSED.equals(bodyResult.get("status"))) {
                return NodeOutcome.fail("Pausing nodes (timer/approval) are not supported inside loop bodies");
            }
            if (Boolean.FALSE.equals(bodyResult.get("success"))) {
                return NodeOutcome.fail("Loop body failed at iteration " + i + ": " + bodyResult.get("error"));
            }
            // Only the delta: body and parent share one variable set, the whole set would contain itself.
            iterationResults.add(EngineResults.iterationResult(before, state.vars));
            iterations++;

            if (breakCondition != null && !breakCondition.isBlank()
                    && runner.conditions.evaluate(breakCondition, state.vars)) {
                broken = true;
                break;
            }
        }

        Map<String, Object> result = new HashMap<>();
        result.put("success", true);
        result.put("iterations", iterations);
        result.put("broken", broken);
        result.put("results", iterationResults);
        state.vars.put(nodeId, result);
        state.vars.put("loopResults", iterationResults);
        state.addStep("loopNode", nodeId, "success",
                "Loop finished after " + iterations + " iterations" + (broken ? " (break condition)" : ""));
        return NodeOutcome.withHandles("continue");
    }

    /**
     * Loads the source page by page through another node (${offset}, ${pageSize}, ${pageNumber}) and runs
     * "batch-body" per entry. Progress is stored in the variables after every page for resuming via startOffset.
     */
    @SuppressWarnings("unchecked")
    NodeOutcome batch(Map<String, Object> configuration, GraphIndex graph, String nodeId, RunState state) {
        Map<String, Object> source = configuration.get("source") instanceof Map
                ? (Map<String, Object>) configuration.get("source") : null;
        if (source == null || asString(source.get("nodeType")) == null) {
            return NodeOutcome.fail("Batch node: 'source.nodeType' is missing - without a source there is nothing to load");
        }
        int pageSize = Math.max(1, toInt(resolveValue(configuration.getOrDefault("pageSize", 100), state.vars)));
        int maxPages = Math.max(1, toInt(resolveValue(configuration.getOrDefault("maxPages", 1000), state.vars)));
        int offset = toInt(resolveValue(configuration.getOrDefault("startOffset", 0), state.vars));
        String itemsPath = asString(configuration.getOrDefault("itemsPath", "data"));
        String itemVariable = asString(configuration.getOrDefault("itemVariable", "item"));

        List<Map<String, Object>> bodyEdges = graph.outgoing(nodeId, "batch-body");
        int pages = 0;
        int processedCount = 0;

        for (int page = 0; page < maxPages; page++) {
            state.vars.put("offset", offset);
            state.vars.put("pageSize", pageSize);
            state.vars.put("pageNumber", page);

            Object sourceConfiguration = source.get("configuration") instanceof Map
                    ? source.get("configuration") : new HashMap<String, Object>();
            Map<String, Object> pseudoNode = GraphRunner.pseudoNode(nodeId + ":source", source.get("nodeType"),
                    sourceConfiguration);
            NodeOutcome pageOutcome = runner.executeNode(pseudoNode, graph, state);
            if (!pageOutcome.success) {
                return NodeOutcome.fail("Batch: page " + page + " could not be loaded: " + pageOutcome.error);
            }
            List<Object> entries = entriesFrom(state.vars.get(nodeId + ":source"), itemsPath);
            if (entries.isEmpty()) {
                break;
            }

            for (Object entry : entries) {
                state.vars.put(itemVariable, entry);
                state.vars.put("currentItem", entry);
                if (!bodyEdges.isEmpty()) {
                    Map<String, Object> bodyResult = runBody(graph, state, bodyEdges);
                    if (STATUS_PAUSED.equals(bodyResult.get("status"))) {
                        return NodeOutcome.fail("Pausing nodes are not possible inside a batch body");
                    }
                    if (Boolean.FALSE.equals(bodyResult.get("success"))) {
                        return NodeOutcome.fail("The batch body failed at entry " + processedCount
                                + ": " + bodyResult.get("error"));
                    }
                }
                processedCount++;
            }

            pages++;
            offset += entries.size();
            Map<String, Object> progress = new LinkedHashMap<>();
            progress.put("pagesProcessed", pages);
            progress.put("itemsProcessed", processedCount);
            progress.put("nextOffset", offset);
            progress.put("done", entries.size() < pageSize);
            state.vars.put(nodeId, progress);
            state.addStep("batchNode", nodeId, "running",
                    "Page " + pages + " processed (" + entries.size() + " entries, in total " + processedCount + ")");
            if (entries.size() < pageSize) {
                break;
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("pagesProcessed", pages);
        result.put("itemsProcessed", processedCount);
        result.put("nextOffset", offset);
        result.put("done", true);
        state.vars.put(nodeId, result);
        state.addStep("batchNode", nodeId, "success",
                "Done: " + processedCount + " entries in " + pages + " page(s)");
        return NodeOutcome.ok();
    }

    private Map<String, Object> runBody(GraphIndex graph, RunState state, List<Map<String, Object>> bodyEdges) {
        RunState bodyState = state.childForBody();
        bodyState.enqueueTargets(bodyEdges);
        Map<String, Object> bodyResult = runner.run(graph, bodyState);
        state.steps = bodyState.steps;
        return bodyResult;
    }

    /** The list at the configured path, else the first list under a common data key. */
    @SuppressWarnings("unchecked")
    private static List<Object> entriesFrom(Object result, String path) {
        if (!(result instanceof Map)) {
            return List.of();
        }
        Map<String, Object> map = (Map<String, Object>) result;
        Object value = map.get(path);
        if (value == null) {
            for (String candidate : new String[]{"data", "rows", "items", "messages", "entries"}) {
                if (map.get(candidate) instanceof List) {
                    value = map.get(candidate);
                    break;
                }
            }
        }
        return value instanceof List ? new ArrayList<>((List<Object>) value) : List.of();
    }
}

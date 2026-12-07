package ai.octryx.capisco.workflow.engine;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Mutable state of one graph run: variables, context, execution path, queue and compensations. */
final class RunState {

    final Map<String, Object> input;
    final Map<String, Object> vars;
    final Map<String, Object> context;
    final List<Map<String, Object>> path;
    final Deque<String> queue = new ArrayDeque<>();
    /** Registered compensations, executed last-registered-first. */
    final Deque<Map<String, Object>> cleanups;
    int steps = 0;
    Object finalResponse;
    /** Dry run: reading steps run, writing steps are only recorded in plannedChanges. */
    boolean dryRun = false;
    List<Map<String, Object>> plannedChanges = Collections.synchronizedList(new ArrayList<>());

    RunState(Map<String, Object> input, Map<String, Object> context) {
        this.input = input != null ? input : new HashMap<>();
        this.context = context != null ? context : new HashMap<>();
        this.vars = new HashMap<>(this.input);
        this.vars.put("input", this.input);
        // Under its own name so it does not shadow a data column called "username".
        this.vars.put("_context", this.context);
        Object probe = this.input.get("_dryRun");
        this.dryRun = Boolean.TRUE.equals(probe) || "true".equalsIgnoreCase(String.valueOf(probe));
        this.path = new ArrayList<>();
        this.cleanups = new ArrayDeque<>();
    }

    private RunState(Map<String, Object> input, Map<String, Object> vars,
                     Map<String, Object> context, List<Map<String, Object>> path, int steps,
                     Deque<Map<String, Object>> cleanups) {
        this.input = input;
        this.vars = vars;
        this.context = context;
        this.path = path;
        this.steps = steps;
        this.cleanups = cleanups;
    }

    /** Parallel branch: own copy of the variables, own path and own compensation stack (thread safety). */
    RunState childForBranch() {
        RunState child = new RunState(input, new HashMap<>(vars), context,
                new ArrayList<>(), steps, new ArrayDeque<>());
        child.dryRun = this.dryRun;
        child.plannedChanges = this.plannedChanges;
        return child;
    }

    /** Loop/batch body: shares variables, path, compensations and planned changes with the parent. */
    RunState childForBody() {
        RunState child = new RunState(input, vars, context, path, steps, cleanups);
        child.dryRun = this.dryRun;
        child.plannedChanges = this.plannedChanges;
        return child;
    }

    void enqueueTargets(List<Map<String, Object>> edges) {
        for (Map<String, Object> edge : edges) {
            queue.add((String) edge.get("target"));
        }
    }

    /** Variables without the internal error markers. */
    Map<String, Object> exportVars() {
        Map<String, Object> export = new HashMap<>(vars);
        export.remove("_lastError");
        export.remove("_lastErrorNodeId");
        return export;
    }

    /**
     * Variables without inputs that pose as node results (same name as a node) or as paths (dotted name).
     * An input the flow has since overwritten stays.
     */
    Map<String, Object> withoutInputShadows(GraphIndex graph) {
        Map<String, Object> view = new HashMap<>(vars);
        for (Map.Entry<String, Object> in : input.entrySet()) {
            String key = in.getKey();
            if (key != null && view.get(key) == in.getValue()
                    && (key.contains(".") || graph.hasNode(key))) {
                view.remove(key);
            }
        }
        return view;
    }

    /** Stores a node result under its id and, if not taken, under its sanitized label. */
    void recordResult(String nodeId, Map<String, Object> data, Map<String, Object> result) {
        vars.put(nodeId, result);
        aliasResult(nodeId, data);
    }

    /**
     * Makes the result a node left under its id also readable under its label, letters, digits and _ only (the editor
     * shows that name), e.g. "Load orders" as Load_orders. A name already taken is left alone.
     */
    void aliasResult(String nodeId, Map<String, Object> data) {
        Object result = vars.get(nodeId);
        String label = data == null ? null : WorkflowContextExpressions.asString(data.get("label"));
        if (result == null || label == null || label.isBlank()) return;
        String alias = label.trim().replaceAll("[^a-zA-Z0-9_]", "_");
        if (alias.equals(nodeId)) return;
        // A node keeps its own alias current (a loop runs it again); a name something else set is left alone.
        if (!vars.containsKey(alias) || nodeId.equals(aliasOwners.get(alias))) {
            vars.put(alias, result);
            aliasOwners.put(alias, nodeId);
        }
    }

    private final Map<String, String> aliasOwners = new java.util.HashMap<>();

    void addStep(String nodeType, String nodeId, String status, String message) {
        path.add(WorkflowContextExpressions.step(nodeType, nodeId, status, message));
    }
}

package ai.octryx.capisco.workflow.engine;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.workflow.engine.NodeOutcome.DEFAULT_HANDLE;

/** Builds the engine result maps (completed, paused, failed) including the display summary. */
final class EngineResults {

    static final String STATUS_COMPLETED = "completed";
    static final String STATUS_PAUSED = "paused";
    static final String STATUS_FAILED = "failed";

    private EngineResults() {
    }

    static Map<String, Object> completed(RunState state) {
        Map<String, Object> result = new HashMap<>();
        Map<String, Object> output = state.exportVars();
        result.put("success", true);
        result.put("status", STATUS_COMPLETED);
        result.put("output", output);
        result.put("executionPath", state.path);
        if (state.finalResponse != null) {
            result.put("response", state.finalResponse);
        }
        Map<String, Object> summary = summary(null, state.path, output);
        if (state.dryRun) {
            result.put("dryRun", true);
            result.put("plannedChanges", state.plannedChanges);
            summary.put("level", "warning");
            summary.put("code", "dryRun");
            summary.put("dryRun", true);
            summary.put("plannedChangeCount", state.plannedChanges.size());
            // Callers build their response from the summary, so the list belongs there too.
            summary.put("plannedChanges", state.plannedChanges);
            summary.put("message", "Dry run: nothing written, "
                    + state.plannedChanges.size() + " change(s) would have occurred");
        }
        result.put("summary", summary);
        return result;
    }

    static Map<String, Object> paused(RunState state, String nodeId, NodeOutcome outcome, long startedAt) {
        Map<String, Object> result = new HashMap<>();
        result.put("success", true);
        result.put("status", STATUS_PAUSED);
        result.put("output", state.exportVars());
        result.put("executionPath", state.path);
        result.put("pausedNodeId", nodeId);
        result.putAll(outcome.suspensionInfo);
        result.put("executionTimeMs", System.currentTimeMillis() - startedAt);
        return result;
    }

    static Map<String, Object> failed(String error, List<Map<String, Object>> path) {
        return failed(error, path, null);
    }

    static Map<String, Object> failed(String error, List<Map<String, Object>> path, Map<String, Object> output) {
        Map<String, Object> result = new HashMap<>();
        result.put("success", false);
        result.put("status", STATUS_FAILED);
        result.put("error", error);
        result.put("executionPath", path);
        if (output != null) {
            result.put("output", output);
        }
        result.put("summary", summary(error, path, output));
        return result;
    }

    /** Level, code and one sentence for the UI; a run that writes but changes nothing is a warning. */
    private static Map<String, Object> summary(String error, List<Map<String, Object>> path,
                                               Map<String, Object> output) {
        List<Map<String, Object>> steps = path != null ? path : List.of();
        List<String> failed = new ArrayList<>();
        for (Map<String, Object> s : steps) {
            if ("error".equals(String.valueOf(s.get("status")))) {
                failed.add(String.valueOf(s.get("message")));
            }
        }

        // Loop iterations share one variable set, so writes are counted per iteration result.
        long[] counter = new long[]{0, 0, 0}; // [writing, changed, connector writes]
        List<?> loopResults = output != null && output.get("loopResults") instanceof List<?> l ? l : null;
        if (loopResults != null && !loopResults.isEmpty()) {
            for (Object entry : loopResults) {
                if (entry instanceof Map<?, ?> m) countWrites(m.values(), counter);
            }
        } else if (output != null) {
            countWrites(output.values(), counter);
        }
        Object iterations = null;
        for (Object value : output != null ? output.values() : List.of()) {
            if (value instanceof Map<?, ?> m && m.get("iterations") instanceof Number n) {
                iterations = n;
                break;
            }
        }
        int writing = (int) counter[0];
        long modified = counter[1];
        long connectorWrites = counter[2];

        Map<String, Object> brief = new LinkedHashMap<>();
        brief.put("steps", steps.size());
        brief.put("failedSteps", failed.size());
        brief.put("writes", writing);
        brief.put("changed", modified);
        brief.put("connectorWrites", connectorWrites);
        if (iterations != null) brief.put("iterations", iterations);

        // The code lets the UI translate; the English message is the fallback.
        if (error != null) {
            brief.put("level", "error");
            brief.put("code", "failed");
            brief.put("message", error);
        } else if (!failed.isEmpty()) {
            brief.put("level", "warning");
            brief.put("code", "stepsFailed");
            brief.put("message", failed.size() + " step(s) failed, the run finished anyway: "
                    + String.join("; ", failed));
        } else if (writing > 0 && modified == 0) {
            brief.put("level", "warning");
            brief.put("code", "nothingChanged");
            brief.put("message", "Finished, but nothing was changed - no record was matched");
        } else {
            brief.put("level", "success");
            brief.put("code", "ok");
            StringBuilder text = new StringBuilder("Finished");
            if (iterations != null) text.append(", ").append(iterations).append(" iteration(s)");
            if (writing > 0) text.append(", ").append(modified).append(" record(s) changed");
            if (connectorWrites > 0) text.append(", ").append(connectorWrites).append(" write(s) to connected systems");
            brief.put("message", text.toString());
        }
        return brief;
    }

    private static void countWrites(Collection<?> values, long[] counter) {
        for (Object value : values) {
            if (value instanceof Map<?, ?> m && m.get("updateCount") instanceof Number count) {
                counter[0]++;
                counter[1] += count.longValue();
            } else if (value instanceof Map<?, ?> m && Boolean.TRUE.equals(m.get("connectorWrite"))) {
                counter[2]++;
            }
        }
    }

    /** Adds the node result and the followed handles to the node's latest successful path entry. */
    static void attachStepDetails(RunState state, String nodeId, NodeOutcome outcome) {
        for (int i = state.path.size() - 1; i >= 0; i--) {
            Map<String, Object> entry = state.path.get(i);
            if (nodeId.equals(entry.get("nodeId")) && "success".equals(entry.get("status"))) {
                Object nodeResult = state.vars.get(nodeId);
                if (nodeResult != null) {
                    entry.put("output", nodeResult);
                }
                if (outcome.handles != null && !outcome.handles.isEmpty()
                        && !(outcome.handles.size() == 1 && DEFAULT_HANDLE.equals(outcome.handles.get(0)))) {
                    entry.put("nextHandles", outcome.handles);
                }
                return;
            }
        }
    }

    /** Entries that are new or changed compared to the snapshot taken before an iteration. */
    static Map<String, Object> iterationResult(Map<String, Object> before, Map<String, Object> after) {
        Map<String, Object> result = new LinkedHashMap<>();
        after.forEach((key, value) -> {
            if ("loopResults".equals(key)) return;
            if (before.get(key) != value) {
                result.put(key, value);
            }
        });
        return result;
    }
}

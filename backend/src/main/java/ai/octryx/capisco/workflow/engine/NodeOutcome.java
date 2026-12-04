package ai.octryx.capisco.workflow.engine;

import java.util.List;
import java.util.Map;

/** Result of one node execution: success, the output handles to follow, or a suspension. */
final class NodeOutcome {

    /** Handle used when a node has a single output. */
    static final String DEFAULT_HANDLE = "output";

    boolean success = true;
    boolean suspended = false;
    String error;
    List<String> handles = List.of(DEFAULT_HANDLE);
    Map<String, Object> suspensionInfo = Map.of();

    static NodeOutcome ok() {
        return new NodeOutcome();
    }

    static NodeOutcome withHandles(String... handles) {
        NodeOutcome outcome = new NodeOutcome();
        outcome.handles = List.of(handles);
        return outcome;
    }

    /** Failure; the runner may still route it along an explicit "error" edge. */
    static NodeOutcome fail(String error) {
        NodeOutcome outcome = new NodeOutcome();
        outcome.success = false;
        outcome.error = error;
        return outcome;
    }

    static NodeOutcome suspend(Map<String, Object> info) {
        NodeOutcome outcome = new NodeOutcome();
        outcome.suspended = true;
        outcome.suspensionInfo = info;
        return outcome;
    }
}

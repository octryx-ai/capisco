package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.model.WorkflowVersion;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** Pausing at approvals and timers, resuming, and subflows. */
class WorkflowGraphEngineSuspendTest extends WorkflowExecutionFixture {

    @Test
    @DisplayName("An approval node pauses the workflow with an approvalId")
    void approvalSuspends() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("a1", "approvalNode", Map.of("title", "Please approve")),
                node("after", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "a1", null),
                edge("a1", "after", "approved"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("paused", result.get("status"));
        assertEquals("approval", result.get("pauseReason"));
        assertEquals("approval-1", result.get("approvalId"));
        assertEquals("a1", result.get("pausedNodeId"));
        assertFalse(nodeExecuted(result, "after"));
        assertNotNull(approvalService.created);
    }

    @Test
    @DisplayName("A timer in schedule mode pauses and creates a job")
    void timerScheduleSuspends() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("t1", "timerNode", Map.of(
                        "timerMode", "schedule", "scheduleType", "delay",
                        "delayAmount", 5, "delayUnit", "minutes")));
        List<Map<String, Object>> edges = List.of(edge("s1", "t1", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("paused", result.get("status"));
        assertEquals("timer", result.get("pauseReason"));
        assertEquals("job-1", result.get("jobId"));
        assertNotNull(jobQueueService.scheduled);
    }

    @Test
    @DisplayName("A short delay timer continues inline")
    void timerShortDelayRunsInline() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("t1", "timerNode", Map.of(
                        "timerMode", "delay", "delayAmount", 1, "delayUnit", "seconds")),
                node("after", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "t1", null),
                edge("t1", "after", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        assertTrue(nodeExecuted(result, "after"));
    }

    @Test
    @DisplayName("Resume follows the given handle and restores the variables")
    void resumeFollowsHandle() {
        scriptRunner.inlineHandler = (content, vars) ->
                Map.of("carried", vars.get("savedValue"));
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("a1", "approvalNode", Map.of("title", "x")),
                node("approvedPath", "scriptNode", new HashMap<>(Map.of("scriptContent", "x"))),
                node("rejectedPath", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "a1", null),
                edge("a1", "approvedPath", "approved"),
                edge("a1", "rejectedPath", "rejected"));

        // Numbers as Integer, the way they arrive after a JSON round trip.
        Map<String, Object> contextData = new HashMap<>();
        contextData.put("vars", new HashMap<>(Map.of("savedValue", "42")));
        contextData.put("context", new HashMap<>(Map.of("workflowId", 1, "workflowVersion", 1)));
        contextData.put("input", new HashMap<>());

        Map<String, Object> result = engine.resumeFromSuspension(nodes, edges, "a1", "approved", contextData);

        assertEquals("completed", result.get("status"));
        assertTrue(nodeExecuted(result, "approvedPath"));
        assertFalse(nodeExecuted(result, "rejectedPath"));
        assertEquals("42", output(result).get("carried"));
    }

    @Test
    @DisplayName("Resume without a connected edge ends the workflow cleanly")
    void resumeWithoutEdgeCompletes() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("a1", "approvalNode", Map.of("title", "x")));
        List<Map<String, Object>> edges = List.of(edge("s1", "a1", null));

        Map<String, Object> result = engine.resumeFromSuspension(
                nodes, edges, "a1", "rejected", new HashMap<>());

        assertEquals(true, result.get("success"));
        assertEquals("completed", result.get("status"));
    }

    @Test
    @DisplayName("restoreSuspensionContext normalises integer ids back to Long/Integer")
    void restoreContextNormalizesTypes() {
        Map<String, Object> contextData = new HashMap<>();
        contextData.put("vars", new HashMap<>());
        contextData.put("context", new HashMap<>(Map.of("workflowId", 7, "workflowVersion", 3)));

        Map<String, Object>[] restored = WorkflowGraphEngine.restoreSuspensionContext(contextData);

        assertEquals(7L, restored[1].get("workflowId"));
        assertEquals(3, restored[1].get("workflowVersion"));
    }

    @Test
    @DisplayName("A subflow executes the child workflow and follows the success handle")
    void subflowExecutesChild() throws Exception {
        givenChildWorkflow();

        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("sub1", "subflowNode", Map.of("workflowId", 99)),
                node("after", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "sub1", null),
                edge("sub1", "after", "success"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        assertTrue(nodeExecuted(result, "after"));
    }

    @Test
    @DisplayName("A subflow with inputMapping gets exactly the mapped fields, not the parent's variables")
    void subflowInputMapping() throws Exception {
        givenChildWorkflow();

        Map<String, Object> mapping = new HashMap<>();
        mapping.put("status", "${plan.status}");
        mapping.put("note", "Call: ${input.note}");
        mapping.put("count", "${plan.count}");
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("sub1", "subflowNode", Map.of("workflowId", 99, "inputMapping", mapping)),
                node("after", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "sub1", null),
                edge("sub1", "after", "success"));
        Map<String, Object> input = new HashMap<>();
        input.put("note", "reached");
        input.put("secret", "parent only");
        input.put("plan", Map.of("status", "waiting", "count", 3));

        Map<String, Object> result = engine.execute(nodes, edges, input, defaultContext());

        assertEquals("completed", result.get("status"));
        @SuppressWarnings("unchecked")
        Map<String, Object> child = (Map<String, Object>) ((Map<String, Object>) result.get("output")).get("sub1");
        @SuppressWarnings("unchecked")
        Map<String, Object> childInput = (Map<String, Object>) ((Map<String, Object>) child.get("output")).get("input");
        assertEquals("waiting", childInput.get("status"));
        assertEquals("Call: reached", childInput.get("note"));
        assertEquals(3, childInput.get("count"));
        assertFalse(childInput.containsKey("secret"));
    }

    /** A published child workflow (id 99) that only has a start node. */
    private void givenChildWorkflow() throws Exception {
        subflowWorkflow = new Workflow();
        subflowWorkflow.setId(99L);
        subflowWorkflow.setName("child");
        subflowWorkflow.setCurrentVersion(1);
        subflowVersion = new WorkflowVersion();
        subflowVersion.setWorkflow(subflowWorkflow);
        subflowVersion.setVersion(1);
        ObjectMapper om = new ObjectMapper();
        subflowVersion.setNodesData(om.writeValueAsString(List.of(node("cs1", "startNode", null))));
        subflowVersion.setEdgesData("[]");
    }

    @Test
    @DisplayName("A subflow picked in the editor (selectedWorkflow) runs that workflow")
    void subflowPickedInEditor() throws Exception {
        givenChildWorkflow();
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("sub1", "subflowNode", Map.of("selectedWorkflow", Map.of("id", 99, "name", "Child"))),
                node("after", "noopNode", null));
        List<Map<String, Object>> edges = List.of(edge("s1", "sub1", null), edge("sub1", "after", "success"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        assertTrue(nodeExecuted(result, "after"));
    }
}

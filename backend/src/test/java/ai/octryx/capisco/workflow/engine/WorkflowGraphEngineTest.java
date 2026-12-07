package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.workflow.service.HttpServiceClient;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** Core traversal: scripts, branching, error routing, responses and condition evaluation. */
class WorkflowGraphEngineTest extends WorkflowExecutionFixture {

    @Test
    @DisplayName("A linear flow: start -> script -> completed, and the script result flows into the variables")
    void linearScriptFlow() {
        scriptRunner.inlineHandler = (content, vars) -> Map.of("greeting", "hello");
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                node("sc1", "scriptNode", new HashMap<>(Map.of("label", "Script", "scriptContent", "x"))));
        List<Map<String, Object>> edges = List.of(edge("s1", "sc1", "output"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals(true, result.get("success"));
        assertEquals("completed", result.get("status"));
        assertEquals("hello", output(result).get("greeting"));
        assertTrue(nodeExecuted(result, "sc1"));
    }

    @Test
    @DisplayName("Linked scripts are executed over the script id")
    void linkedScript() {
        scriptRunner.linkedHandler = (id, vars) -> Map.of("fromScript", id);
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                node("sc1", "scriptNode", new HashMap<>(Map.of("useLinkedScript", true, "linkedScriptId", 42))));
        List<Map<String, Object>> edges = List.of(edge("s1", "sc1", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        assertEquals(42L, output(result).get("fromScript"));
    }

    @Test
    @DisplayName("A conditional follows the first matching branch")
    void conditionalMatchingBranch() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("c1", "conditionalNode", Map.of("branches",
                        List.of(Map.of("condition", "amount > 100")))),
                node("big", "noopNode", null),
                node("small", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "c1", null),
                edge("c1", "big", "branch-0"),
                edge("c1", "small", "else"));

        Map<String, Object> result = engine.execute(nodes, edges,
                new HashMap<>(Map.of("amount", 150)), defaultContext());

        assertEquals("completed", result.get("status"));
        assertTrue(nodeExecuted(result, "big"));
        assertFalse(nodeExecuted(result, "small"));
    }

    @Test
    @DisplayName("Without a match a conditional falls back to the else path")
    void conditionalElsePath() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("c1", "conditionalNode", Map.of("branches",
                        List.of(Map.of("condition", "amount > 100")))),
                node("big", "noopNode", null),
                node("small", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "c1", null),
                edge("c1", "big", "branch-0"),
                edge("c1", "small", "else"));

        Map<String, Object> result = engine.execute(nodes, edges,
                new HashMap<>(Map.of("amount", 50)), defaultContext());

        assertTrue(nodeExecuted(result, "small"));
        assertFalse(nodeExecuted(result, "big"));
    }

    @Test
    @DisplayName("A condition that cannot be evaluated fails the run instead of picking a branch")
    void conditionalWithBrokenConditionFails() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("c1", "conditionalNode", Map.of("branches",
                        List.of(Map.of("condition", "unknown_order.status == 'open'")))),
                node("yes", "noopNode", null),
                node("no", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "c1", null),
                edge("c1", "yes", "branch-0"),
                edge("c1", "no", "else"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertNotEquals("completed", result.get("status"));
        assertFalse(nodeExecuted(result, "yes"));
        assertFalse(nodeExecuted(result, "no"));
        assertTrue(String.valueOf(result.get("error")).contains("could not be evaluated"), String.valueOf(result));
    }

    @Test
    @DisplayName("Authorization: denied follows the denied handle")
    void authorizationDenied() {
        authService.authorized = false;
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("a1", "authorizationNode", Map.of("requiredRoles", List.of("ADMIN"))),
                node("ok", "noopNode", null),
                node("denied", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "a1", null),
                edge("a1", "ok", "authorized"),
                edge("a1", "denied", "denied"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertTrue(nodeExecuted(result, "denied"));
        assertFalse(nodeExecuted(result, "ok"));
    }

    @Test
    @DisplayName("An HTTP error follows the error edge when one is connected")
    void httpErrorRoutedToErrorEdge() {
        httpClient.next = HttpServiceClient.ServiceResponse.error("boom", 500);
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("h1", "httpRequestNode", Map.of("url", "http://x")),
                node("okPath", "noopNode", null),
                node("errPath", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "h1", null),
                edge("h1", "okPath", "success"),
                edge("h1", "errPath", "error"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        assertTrue(nodeExecuted(result, "errPath"));
        assertFalse(nodeExecuted(result, "okPath"));
    }

    @Test
    @DisplayName("An HTTP error without an error edge makes the workflow fail")
    void httpErrorWithoutErrorEdgeFails() {
        httpClient.next = HttpServiceClient.ServiceResponse.error("boom", 500);
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("h1", "httpRequestNode", Map.of("url", "http://x")));
        List<Map<String, Object>> edges = List.of(edge("s1", "h1", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals(false, result.get("success"));
        assertEquals("failed", result.get("status"));
    }

    @Test
    @DisplayName("ErrorHandler: a script error is caught over the error edge and continues as handled")
    void errorHandlerHandlesFailure() {
        scriptRunner.inlineHandler = (content, vars) -> Map.of("error", "broken");
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                node("sc1", "scriptNode", new HashMap<>(Map.of("scriptContent", "x"))),
                nodeWithConfig("eh1", "errorHandlerNode", Map.of("action", "continue")),
                node("recovered", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "sc1", null),
                edge("sc1", "eh1", "error"),
                edge("eh1", "recovered", "handled"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        assertTrue(nodeExecuted(result, "recovered"));
    }

    @Test
    @DisplayName("A response node resolves ${...} placeholders and returns the response")
    void responseTemplateResolved() {
        scriptRunner.inlineHandler = (content, vars) -> Map.of("category", "big");
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                node("sc1", "scriptNode", new HashMap<>(Map.of("scriptContent", "x"))),
                nodeWithConfig("r1", "responseNode", Map.of("responseTemplate",
                        Map.of("result", "${category}"))));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "sc1", null),
                edge("sc1", "r1", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        @SuppressWarnings("unchecked")
        Map<String, Object> response = (Map<String, Object>) result.get("response");
        assertEquals("big", response.get("result"));
    }

    @Test
    @DisplayName("Response template: one placeholder keeps lists and maps, scalars and mixed text stay text")
    void responseTemplateKeepsStructuredValues() {
        Map<String, Object> template = new HashMap<>();
        template.put("rows", "${input.rows}");
        template.put("first", " ${input.rows.0} ");
        template.put("count", "${input.count}");
        template.put("text", "Rows: ${input.rows}");
        List<Map<String, Object>> nodes = List.of(node("start", "startNode", null),
                nodeWithConfig("answer", "responseNode", Map.of("responseTemplate", template)));
        List<Map<String, Object>> edges = List.of(edge("start", "answer", null));
        Map<String, Object> input = new HashMap<>();
        input.put("rows", List.of(Map.of("id", "39"), Map.of("id", "6")));
        input.put("count", 2);

        Map<String, Object> result = engine.execute(nodes, edges, input, defaultContext());

        assertEquals(Boolean.TRUE, result.get("success"), String.valueOf(result));
        @SuppressWarnings("unchecked")
        Map<String, Object> answer = (Map<String, Object>) ((Map<String, Object>) output(result).get("answer")).get("response");
        assertEquals(List.of(Map.of("id", "39"), Map.of("id", "6")), answer.get("rows"));
        assertEquals(Map.of("id", "39"), answer.get("first"));
        assertEquals("2", answer.get("count"), "scalars stay text for existing consumers");
        assertEquals("Rows: [{id=39}, {id=6}]", answer.get("text"));
    }

    @Test
    @DisplayName("A queue node sends the message with a resolved payload and continues")
    void queueNodePublishes() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("q1", "queueNode", Map.of(
                        "brokerType", "kafka", "destination", "orders",
                        "payload", Map.of("customer", "${customer}"))),
                node("after", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "q1", null),
                edge("q1", "after", null));

        Map<String, Object> result = engine.execute(nodes, edges,
                new HashMap<>(Map.of("customer", "otto")), defaultContext());

        assertEquals("completed", result.get("status"));
        assertEquals(1, queueNodeService.published.size());
        assertEquals("orders", queueNodeService.published.get(0).get("destination"));
        @SuppressWarnings("unchecked")
        Map<String, Object> payload = (Map<String, Object>) queueNodeService.published.get(0).get("payload");
        assertEquals("otto", payload.get("customer"));
        assertTrue(nodeExecuted(result, "after"));
    }

    @Test
    @DisplayName("An event node fires the event and continues")
    void eventNodeFires() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("e1", "eventNode", Map.of("eventType", "IN_APP", "title", "Hi")),
                node("after", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "e1", null),
                edge("e1", "after", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        assertEquals(1, eventNodeService.firedEvents.size());
        assertTrue(nodeExecuted(result, "after"));
    }

    @Test
    @DisplayName("Cyclic graphs run into the step limit instead of forever")
    void cycleHitsMaxSteps() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                node("a", "noopNode", null),
                node("b", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "a", null),
                edge("a", "b", null),
                edge("b", "a", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals(false, result.get("success"));
        assertTrue(String.valueOf(result.get("error")).contains("Maximum number of execution steps"));
    }

    @Test
    @DisplayName("The execution path carries the step results and the chosen path")
    void stepDetailsAttached() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("c1", "conditionalNode", Map.of("branches",
                        List.of(Map.of("condition", "amount > 100")))),
                node("big", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "c1", null),
                edge("c1", "big", "branch-0"));

        Map<String, Object> result = engine.execute(nodes, edges,
                new HashMap<>(Map.of("amount", 150)), defaultContext());

        Map<String, Object> condStep = path(result).stream()
                .filter(s -> "c1".equals(s.get("nodeId")) && "success".equals(s.get("status")))
                .findFirst().orElseThrow();
        assertNotNull(condStep.get("output"), "the step has to carry its result");
        assertEquals(List.of("branch-0"), condStep.get("nextHandles"));
    }

    @Test
    @DisplayName("Unknown node types are passed through instead of stopping the run")
    void unknownNodeTypePassesThrough() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                node("x1", "futureNode", null),
                node("after", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "x1", null),
                edge("x1", "after", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        assertTrue(nodeExecuted(result, "after"));
    }

    @Test
    @DisplayName("Condition evaluation covers comparisons and booleans")
    void conditionEvaluator() {
        Map<String, Object> vars = new HashMap<>(Map.of(
                "amount", 150, "name", "otto", "flag", true));

        assertTrue(engine.evaluateCondition("amount > 100", vars));
        assertFalse(engine.evaluateCondition("amount < 100", vars));
        assertTrue(engine.evaluateCondition("amount >= 150", vars));
        assertTrue(engine.evaluateCondition("name == 'otto'", vars));
        assertFalse(engine.evaluateCondition("name != 'otto'", vars));
        assertTrue(engine.evaluateCondition("flag", vars));
        assertFalse(engine.evaluateCondition("", vars));
        assertFalse(engine.evaluateCondition(null, vars));
    }

    @Test
    @DisplayName("Authorization: the editor's custom denied message is the answer")
    void authorizationCustomMessage() {
        authService.authorized = false;
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("a1", "authorizationNode", Map.of("requiredRoles", List.of("ADMIN"),
                        "customResponses", Map.of("denied", "Only the desk lead may do this."))),
                node("denied", "noopNode", null));
        List<Map<String, Object>> edges = List.of(edge("s1", "a1", null), edge("a1", "denied", "denied"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        Map<?, ?> step = path(result).stream().filter(s -> "a1".equals(s.get("nodeId")) && "success".equals(s.get("status"))).findFirst().orElseThrow();
        assertTrue(String.valueOf(step.get("message")).contains("Only the desk lead may do this."), String.valueOf(step));
    }

    @Test
    @DisplayName("A node's 'keep the result as' name holds its value for later conditions")
    void namedResults() {
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("e1", "expressionNode", Map.of("expression", "Order_${id}", "resultVar", "orderName")),
                nodeWithConfig("a1", "aggregatorNode", Map.of("inputVar", "lines", "outputVar", "totals",
                        "aggregations", List.of(Map.of("type", "sum", "field", "amount", "as", "total")))),
                nodeWithConfig("c1", "conditionalNode", Map.of("branches", List.of(Map.of("label", "named",
                        "condition", "orderName === 'Order_7' && totals[0].total === 12")))),
                node("yes", "noopNode", null));
        List<Map<String, Object>> edges = List.of(edge("s1", "e1", null), edge("e1", "a1", null), edge("a1", "c1", null),
                edge("c1", "yes", "branch-0"));
        Map<String, Object> input = new HashMap<>(Map.of("id", 7,
                "lines", List.of(Map.of("amount", 5), Map.of("amount", 7))));

        Map<String, Object> result = engine.execute(nodes, edges, input, defaultContext());

        assertTrue(nodeExecuted(result, "yes"), String.valueOf(path(result)));
    }

    @Test
    @DisplayName("Every node's result is also readable under its label, as the editor shows it")
    void resultUnderLabel() {
        Map<String, Object> expression = new HashMap<>(Map.of("label", "Order name",
                "configuration", Map.of("expression", "Order_${id}")));
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                Map.of("id", "expressionNode-1a2b3c4d", "type", "expressionNode", "data", expression),
                nodeWithConfig("c1", "conditionalNode", Map.of("branches", List.of(Map.of("label", "by label",
                        "condition", "Order_name.result === 'Order_7'")))),
                node("yes", "noopNode", null));
        List<Map<String, Object>> edges = List.of(edge("s1", "expressionNode-1a2b3c4d", null),
                edge("expressionNode-1a2b3c4d", "c1", null), edge("c1", "yes", "branch-0"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(Map.of("id", 7)), defaultContext());

        assertTrue(nodeExecuted(result, "yes"), String.valueOf(path(result)));
    }
}

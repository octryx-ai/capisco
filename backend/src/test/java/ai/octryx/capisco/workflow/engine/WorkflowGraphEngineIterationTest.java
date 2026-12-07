package ai.octryx.capisco.workflow.engine;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

/** Loops, batches, mappings, retries and compensations. */
class WorkflowGraphEngineIterationTest extends WorkflowExecutionFixture {

    @Test
    @DisplayName("A FOR_COUNT loop executes the body exactly count times")
    void loopForCount() {
        AtomicInteger bodyRuns = new AtomicInteger();
        scriptRunner.inlineHandler = (content, vars) -> {
            bodyRuns.incrementAndGet();
            return Map.of("run", bodyRuns.get());
        };
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("l1", "loopNode", Map.of("loopType", "FOR_COUNT", "count", 3)),
                node("body", "scriptNode", new HashMap<>(Map.of("scriptContent", "x"))),
                node("after", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "l1", null),
                edge("l1", "body", "loop-body"),
                edge("l1", "after", "continue"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        assertEquals(3, bodyRuns.get());
        assertTrue(nodeExecuted(result, "after"));
        @SuppressWarnings("unchecked")
        Map<String, Object> loopResult = (Map<String, Object>) output(result).get("l1");
        assertEquals(3, loopResult.get("iterations"));
    }

    @Test
    @DisplayName("A FOR_EACH loop iterates the collection and provides item")
    void loopForEach() {
        List<Object> seenItems = new ArrayList<>();
        scriptRunner.inlineHandler = (content, vars) -> {
            seenItems.add(vars.get("item"));
            return Map.of();
        };
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("l1", "loopNode", Map.of("loopType", "FOR_EACH", "collection", "items")),
                node("body", "scriptNode", new HashMap<>(Map.of("scriptContent", "x"))));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "l1", null),
                edge("l1", "body", "loop-body"));

        Map<String, Object> result = engine.execute(nodes, edges,
                new HashMap<>(Map.of("items", List.of("a", "b"))), defaultContext());

        assertEquals("completed", result.get("status"));
        assertEquals(List.of("a", "b"), seenItems);
    }

    @Test
    @DisplayName("A loop stops when the break condition is met")
    void loopBreakCondition() {
        AtomicInteger bodyRuns = new AtomicInteger();
        scriptRunner.inlineHandler = (content, vars) -> {
            bodyRuns.incrementAndGet();
            return Map.of();
        };
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("l1", "loopNode", Map.of(
                        "loopType", "FOR_COUNT", "count", 10, "breakCondition", "i >= 1")),
                node("body", "scriptNode", new HashMap<>(Map.of("scriptContent", "x"))));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "l1", null),
                edge("l1", "body", "loop-body"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        assertEquals(2, bodyRuns.get(), "break after the iteration with i=1 (second run)");
    }

    @Test
    @DisplayName("A batch processes page by page up to the incomplete last page")
    void theBatchWorksPageByPage() {
        // The source returns 2 full pages of 3 and a third one with 2 entries
        List<Integer> all = List.of(1, 2, 3, 4, 5, 6, 7, 8);
        FakeDataQueryNodeService.supplier = cfg -> {
            int offset = Integer.parseInt(String.valueOf(cfg.getOrDefault("offset", "0")));
            int limit = Integer.parseInt(String.valueOf(cfg.getOrDefault("limit", "3")));
            int upTo = Math.min(offset + limit, all.size());
            return offset >= all.size() ? List.of() : new ArrayList<Object>(all.subList(offset, upTo));
        };

        Map<String, Object> source = new HashMap<>();
        source.put("nodeType", "dataQueryNode");
        source.put("configuration", Map.of("offset", "${offset}", "limit", "${pageSize}"));
        Map<String, Object> cfg = new HashMap<>();
        cfg.put("source", source);
        cfg.put("pageSize", 3);
        cfg.put("itemsPath", "data");

        List<Map<String, Object>> nodes = List.of(
                node("start", "startNode", null),
                nodeWithConfig("batch", "batchNode", cfg));
        List<Map<String, Object>> edges = List.of(edge("start", "batch", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), new HashMap<>());

        assertEquals(Boolean.TRUE, result.get("success"));
        @SuppressWarnings("unchecked")
        Map<String, Object> output = (Map<String, Object>) result.get("output");
        @SuppressWarnings("unchecked")
        Map<String, Object> progress = (Map<String, Object>) output.get("batch");
        assertEquals(8, progress.get("itemsProcessed"), "every entry has to be processed");
        assertEquals(3, progress.get("pagesProcessed"), "three pages: 3 + 3 + 2");
    }

    @Test
    @DisplayName("Mapping maps fields, over nested paths too, with a fallback value")
    void theMappingMapsTheFields() {
        Map<String, Object> cfg = new HashMap<>();
        cfg.put("targetVariable", "target");
        cfg.put("mappings", List.of(
                Map.of("target", "customerNumber", "source", "order.customer.number"),
                Map.of("target", "amount", "source", "order.amount"),
                Map.of("target", "currency", "source", "order.currency", "default", "EUR")));

        List<Map<String, Object>> nodes = List.of(
                node("start", "startNode", null),
                nodeWithConfig("map", "mappingNode", cfg));
        List<Map<String, Object>> edges = List.of(edge("start", "map", null));

        Map<String, Object> input = new HashMap<>();
        input.put("order", Map.of("customer", Map.of("number", "1042"), "amount", 250));

        Map<String, Object> result = engine.execute(nodes, edges, input, new HashMap<>());

        assertEquals(Boolean.TRUE, result.get("success"));
        @SuppressWarnings("unchecked")
        Map<String, Object> output = (Map<String, Object>) result.get("output");
        @SuppressWarnings("unchecked")
        Map<String, Object> target = (Map<String, Object>) output.get("target");
        assertEquals("1042", target.get("customerNumber"), "a nested path has to be resolved");
        assertEquals(250, target.get("amount"));
        assertEquals("EUR", target.get("currency"), "a missing source has to take the fallback");
    }

    @Test
    @DisplayName("Retry policy: the node is retried until it succeeds")
    void nodeRetriesUntilSuccess() {
        AtomicInteger calls = new AtomicInteger();
        scriptRunner.inlineHandler = (content, vars) ->
                calls.incrementAndGet() < 3 ? Map.of("error", "flaky") : Map.of("ok", true);
        Map<String, Object> data = new HashMap<>();
        data.put("scriptContent", "x");
        data.put("configuration", Map.of("retryAttempts", 3, "retryDelayMs", 1));
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                node("sc1", "scriptNode", data),
                node("after", "noopNode", null));
        List<Map<String, Object>> edges = List.of(
                edge("s1", "sc1", null),
                edge("sc1", "after", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("completed", result.get("status"));
        assertEquals(3, calls.get(), "Two failures + one success");
        assertTrue(nodeExecuted(result, "after"));
    }

    @Test
    @DisplayName("Retry policy: once exhausted, the normal error routing takes over")
    void nodeRetryExhaustedFails() {
        AtomicInteger calls = new AtomicInteger();
        scriptRunner.inlineHandler = (content, vars) -> {
            calls.incrementAndGet();
            return Map.of("error", "broken");
        };
        Map<String, Object> data = new HashMap<>();
        data.put("scriptContent", "x");
        data.put("configuration", Map.of("retryAttempts", 2, "retryDelayMs", 1));
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                node("sc1", "scriptNode", data));
        List<Map<String, Object>> edges = List.of(edge("s1", "sc1", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), defaultContext());

        assertEquals("failed", result.get("status"));
        assertEquals(3, calls.get(), "First attempt + 2 retries");
    }

    @Test
    @DisplayName("Once the retries are used up the flow continues over the dead-letter output")
    void deadLetterAfterRetries() {
        AtomicInteger attempts = new AtomicInteger();
        scriptRunner.inlineHandler = (content, vars) -> {
            attempts.incrementAndGet();
            return Map.of("error", "the other side cannot be reached");
        };

        Map<String, Object> payload = new HashMap<>();
        payload.put("script", "irgendwas");
        Map<String, Object> cfg = new HashMap<>();
        cfg.put("retryAttempts", 2);
        cfg.put("retryDelayMs", 1);
        cfg.put("retryBackoff", "exponential");
        payload.put("configuration", cfg);

        List<Map<String, Object>> nodes = List.of(
                node("start", "startNode", null),
                node("flaky", "scriptNode", payload),
                nodeWithConfig("sammler", "responseNode", new HashMap<>()));
        List<Map<String, Object>> edges = List.of(
                edge("start", "flaky", null), edge("flaky", "sammler", "deadLetter"));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), new HashMap<>());

        assertEquals(3, attempts.get(), "once regularly plus two retries");
        assertEquals(Boolean.TRUE, result.get("success"),
                "through the dead-letter exit the run continues in an orderly way instead of failing hard");
    }

    @Test
    @DisplayName("A registered compensation runs at the end of the flow")
    void compensationRunsOnSuccess() {
        FakeKeyValueNodeService.calls.clear();
        Map<String, Object> compensation = new HashMap<>();
        compensation.put("nodeType", "keyValueNode");
        compensation.put("label", "release the lock");
        compensation.put("configuration", Map.of("operation", "RELEASE_LOCK"));

        List<Map<String, Object>> nodes = List.of(
                node("start", "startNode", null),
                nodeWithConfig("comp", "compensationNode", compensation),
                nodeWithConfig("end", "responseNode", new HashMap<>()));
        List<Map<String, Object>> edges = List.of(
                edge("start", "comp", null), edge("comp", "end", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), new HashMap<>());

        assertEquals(Boolean.TRUE, result.get("success"));
        assertTrue(FakeKeyValueNodeService.calls.contains("RELEASE_LOCK"),
                "the clean-up action has to have run, was: " + FakeKeyValueNodeService.calls);
    }

    @Test
    @DisplayName("A compensation runs even when a later step fails")
    void compensationRunsOnFailure() {
        FakeKeyValueNodeService.calls.clear();
        Map<String, Object> compensation = new HashMap<>();
        compensation.put("nodeType", "keyValueNode");
        compensation.put("label", "release the lock");
        compensation.put("configuration", Map.of("operation", "RELEASE_LOCK"));

        Map<String, Object> script = new HashMap<>();
        script.put("script", "irgendwas");
        script.put("language", "javascript");
        // The script returns an error and there is no error path, so the flow ends hard.
        scriptRunner.inlineHandler = (content, vars) -> Map.of("error", "Script failed");

        List<Map<String, Object>> nodes = List.of(
                node("start", "startNode", null),
                nodeWithConfig("comp", "compensationNode", compensation),
                node("broken", "scriptNode", script));
        List<Map<String, Object>> edges = List.of(
                edge("start", "comp", null), edge("comp", "broken", null));

        Map<String, Object> result = engine.execute(nodes, edges, new HashMap<>(), new HashMap<>());

        assertEquals(Boolean.FALSE, result.get("success"), "the run has to fail");
        assertTrue(FakeKeyValueNodeService.calls.contains("RELEASE_LOCK"),
                "the clean-up matters most when something failed, was: " + FakeKeyValueNodeService.calls);
    }

    @Test
    @DisplayName("A loop configured in the editor: its list, item name and range keys are read")
    void loopWithEditorKeys() {
        List<Object> seen = new ArrayList<>();
        scriptRunner.inlineHandler = (content, vars) -> {
            seen.add(vars.containsKey("order") ? vars.get("order") : vars.get("i"));
            return Map.of();
        };
        List<Map<String, Object>> edges = List.of(edge("s1", "l1", null), edge("l1", "body", "loop-body"));
        engine.execute(List.of(node("s1", "startNode", null),
                nodeWithConfig("l1", "loopNode", Map.of("loopType", "FOR_EACH", "arrayVariable", "orders", "itemVariable", "order")),
                node("body", "scriptNode", new HashMap<>(Map.of("scriptContent", "x")))), edges,
                new HashMap<>(Map.of("orders", List.of("o-1", "o-2"))), defaultContext());
        assertEquals(List.of("o-1", "o-2"), seen, "the items under the editor's item name");
        seen.clear();
        scriptRunner.inlineHandler = (content, vars) -> {
            seen.add(vars.get("item"));
            return Map.of();
        };
        engine.execute(List.of(node("s1", "startNode", null),
                nodeWithConfig("l1", "loopNode", Map.of("loopType", "FOR_RANGE", "start", 2, "end", 6, "step", 2)),
                node("body", "scriptNode", new HashMap<>(Map.of("scriptContent", "x")))), edges, new HashMap<>(), defaultContext());
        assertEquals(List.of(2, 4, 6), seen, "the range from the editor's start, end and step");
    }
}

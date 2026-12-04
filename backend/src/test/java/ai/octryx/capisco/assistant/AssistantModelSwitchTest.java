package ai.octryx.capisco.assistant;

import org.junit.jupiter.api.*;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

/** Model changes during a conversation: record history only travels to models approved then and now. */
class AssistantModelSwitchTest extends AssistantRunFixture {
    @Test
    void modelChangeAfterRecordTurnFailsBeforePromptPersistenceOrGateway() {
        AssistantConversationTest.login("alice");
        var store = new Store();
        store.c.transcript =
                "[{\"role\":\"user\",\"text\":\"record"
                    + " question\",\"context\":{\"selectedReferences\":1},\"model\":{\"alias\":\"default\"}},{\"role\":\"assistant\",\"text\":\"sensitive"
                    + " derived result\"}]";
        String before = store.c.transcript;
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        var gateway =
                new AssistantGateway(settings) {
                    @Override
                    public com.fasterxml.jackson.databind.JsonNode complete(
                            String model,
                            List<Map<String, Object>> m,
                            List<Map<String, Object>> t) {
                        calls.incrementAndGet();
                        throw new AssertionError("must not reach gateway");
                    }
                };
        var tools =
                new AssistantTools(
                        identity,
                        settings,
                        null,
                        new AssistantDataPolicy(settings),
                        null,
                        null,
                        null,
                        null,
                        List.of());
        var runs = new AssistantRunService(settings, identity, store, gateway, tools, null);
        try {
            var failure =
                    assertThrows(
                            org.springframework.security.access.AccessDeniedException.class,
                            () ->
                                    runs.start(
                                            "c",
                                            "new secret question",
                                            "fast",
                                            new AssistantTools.Context(
                                                    null, false, Map.of(), List.of())));
            assertEquals("assistant.dataModelChanged", failure.getMessage());
            assertEquals(before, store.c.transcript);
            assertEquals(0, calls.get());
        } finally {
            runs.close();
        }
    }

    @Test
    void controlledModelSwitchUsesOnlyHistoricallyAndCurrentlyApprovedRecordHistory()
            throws Exception {
        AssistantConversationTest.login("alice");
        var store = new Store();
        store.c.transcript =
                "[{\"role\":\"user\",\"text\":\"record"
                    + " question\",\"context\":{\"selectedReferences\":1,\"recordModels\":[\"default\",\"fast\"]}},{\"role\":\"assistant\",\"text\":\"record"
                    + " score"
                    + " 42\",\"sources\":[{\"kind\":\"DATASET\",\"dataset\":\"orders\",\"authorizationStamp\":\"f"
                            + "ixture-stamp\",\"model\":\"default\",\"allowedModels\":[\"default\",\"fast\"]}]}]";
        var allowed =
                AssistantSafetyTest.settings(
                        "http://localhost/v1/chat/completions",
                        "",
                        true,
                        "{\"orders\":{\"keyColumns\":[\"id\"],\"fields\":[\"id\"],\"allowedModels\":[\"default\",\"fast\"]}}");
        var observed = new CountDownLatch(1);
        var gateway =
                new AssistantGateway(allowed) {
                    @Override
                    public com.fasterxml.jackson.databind.JsonNode complete(
                            String model,
                            List<Map<String, Object>> messages,
                            List<Map<String, Object>> definitions) {
                        assertEquals("fast", model);
                        assertTrue(AssistantJson.write(messages).contains("record score 42"));
                        observed.countDown();
                        return AssistantJson.read("{\"content\":\"authorized continuation\"}");
                    }
                };
        var tools =
                new AssistantTools(
                        identity,
                        allowed,
                        null,
                        new AssistantDataPolicy(allowed),
                        null,
                        null,
                        null,
                        null,
                        List.of());
        tools.setDataAuthorization(
                new AssistantDataAuthorization(null, null, null) {
                    @Override
                    public String stamp(String name) {
                        return "fixture-stamp";
                    }
                });
        var runs = new AssistantRunService(allowed, identity, store, gateway, tools, null);
        try {
            runs.start(
                    "c",
                    "Continue",
                    "fast",
                    new AssistantTools.Context(null, false, Map.of(), List.of()));
            assertTrue(observed.await(2, TimeUnit.SECONDS));
        } finally {
            runs.close();
        }
        // Revoked record permission is checked even if a synthetic identity keeps its old scope.
        var revoked =
                AssistantSafetyTest.settings(
                        "http://localhost/v1/chat/completions",
                        "",
                        true,
                        "{\"orders\":{\"keyColumns\":[\"id\"],\"fields\":[\"id\"],\"allowedModels\":[\"default\"]}}");
        var deniedTools =
                new AssistantTools(
                        identity,
                        revoked,
                        null,
                        new AssistantDataPolicy(revoked),
                        null,
                        null,
                        null,
                        null,
                        List.of());
        var deniedRuns =
                new AssistantRunService(revoked, identity, store, gateway, deniedTools, null);
        String before = store.c.transcript;
        try {
            assertThrows(
                    org.springframework.security.access.AccessDeniedException.class,
                    () ->
                            deniedRuns.start(
                                    "c",
                                    "Must not persist",
                                    "fast",
                                    new AssistantTools.Context(null, false, Map.of(), List.of())));
            assertEquals(before, store.c.transcript);
        } finally {
            deniedRuns.close();
        }
    }

    @Test
    void revokedSourceIsStoppedBeforeSecondGatewayCall() throws Exception {
        AssistantConversationTest.login("alice");
        var store = new Store();
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        var gateway =
                new AssistantGateway(settings) {
                    @Override
                    public com.fasterxml.jackson.databind.JsonNode complete(
                            String model,
                            List<Map<String, Object>> messages,
                            List<Map<String, Object>> definitions) {
                        calls.incrementAndGet();
                        return AssistantJson.read(
                                "{\"tool_calls\":[{\"id\":\"fixture\",\"function\":{\"name\":\"read_selection\",\"arguments\":\"{}\"}}]}");
                    }
                };
        var tools =
                new AssistantTools(
                        identity,
                        settings,
                        null,
                        new AssistantDataPolicy(settings),
                        null,
                        null,
                        null,
                        null,
                        List.of()) {
                    @Override
                    public Object execute(
                            String name,
                            com.fasterxml.jackson.databind.JsonNode args,
                            Execution execution) {
                        execution.sources().add(Map.of("kind", "DATASET", "dataset", "orders"));
                        return Map.of("rows", List.of(Map.of("value", "private-record")));
                    }

                    @Override
                    public void validateCurrentSource(
                            com.fasterxml.jackson.databind.JsonNode source, String model) {
                        throw new org.springframework.security.access.AccessDeniedException(
                                "assistant.scopeChanged");
                    }
                };
        var runs = new AssistantRunService(settings, identity, store, gateway, tools, null);
        try {
            var run =
                    runs.start(
                            "c",
                            "fixture",
                            new AssistantTools.Context(null, false, Map.of(), List.of()));
            String id = String.valueOf(run.get("id"));
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
            while (!"FAILED".equals(runs.get(id).get("status")) && System.nanoTime() < deadline)
                Thread.sleep(10);
            assertEquals("FAILED", runs.get(id).get("status"));
            assertEquals(1, calls.get());
            assertFalse(store.c.transcript.contains("private-record"));
        } finally {
            runs.close();
        }
    }
}

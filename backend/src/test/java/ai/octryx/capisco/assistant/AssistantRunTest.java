package ai.octryx.capisco.assistant;

import org.junit.jupiter.api.*;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

class AssistantRunTest extends AssistantRunFixture {
    @Test
    void asyncPreservesIdentityAndCancellationCannotSaveAnswer() throws Exception {
        AssistantConversationTest.login("alice");
        var store = new Store();
        var started = new CountDownLatch(1);
        var interrupted = new CountDownLatch(1);
        var gateway =
                new AssistantGateway(settings) {
                    @Override
                    public com.fasterxml.jackson.databind.JsonNode complete(
                            String model, List<Map<String, Object>> m, List<Map<String, Object>> t)
                            throws InterruptedException {
                        assertEquals("alice", identity.owner());
                        started.countDown();
                        try {
                            new CountDownLatch(1).await();
                        } catch (InterruptedException e) {
                            interrupted.countDown();
                            throw e;
                        }
                        return null;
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
            var r =
                    runs.start(
                            "c",
                            "fixture",
                            new AssistantTools.Context(null, false, Map.of(), List.of()));
            assertTrue(started.await(2, TimeUnit.SECONDS));
            assertThrows(
                    org.springframework.web.server.ResponseStatusException.class,
                    () ->
                            runs.start(
                                    "c",
                                    "duplicate",
                                    new AssistantTools.Context(null, false, Map.of(), List.of())));
            assertEquals("CANCELLED", runs.cancel(String.valueOf(r.get("id"))).get("status"));
            assertTrue(interrupted.await(2, TimeUnit.SECONDS));
            assertEquals(
                    1,
                    AssistantJson.array(store.c.transcript).size(),
                    "Only user's message persists, no cancelled answer");
            AssistantConversationTest.login("bob");
            assertThrows(
                    org.springframework.web.server.ResponseStatusException.class,
                    () -> runs.get(String.valueOf(r.get("id"))));
        } finally {
            runs.close();
        }
    }

    @Test
    void completedRunReleasesAdmissionForNextQuestion() throws Exception {
        AssistantConversationTest.login("alice");
        var store = new Store();
        var gateway =
                new AssistantGateway(settings) {
                    @Override
                    public com.fasterxml.jackson.databind.JsonNode complete(
                            String model,
                            List<Map<String, Object>> m,
                            List<Map<String, Object>> t) {
                        return AssistantJson.read("{\"content\":\"fixture answer\"}");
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
            var context = new AssistantTools.Context(null, false, Map.of(), List.of());
            var first = runs.start("c", "first", context);
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
            while (!"COMPLETED".equals(runs.get(String.valueOf(first.get("id"))).get("status"))
                    && System.nanoTime() < deadline) Thread.sleep(5);
            assertEquals("COMPLETED", runs.get(String.valueOf(first.get("id"))).get("status"));
            Map<String, Object> next = null;
            while (next == null && System.nanoTime() < deadline) {
                try {
                    next = runs.start("c", "second", context);
                } catch (org.springframework.web.server.ResponseStatusException busy) {
                    Thread.sleep(5);
                }
            }
            assertNotNull(next, "A completed worker must release the user's admission");
        } finally {
            runs.close();
        }
    }

    @Test
    void followupIncludesDatedSourcesAndExplicitPageIdentity() throws Exception {
        AssistantConversationTest.login("alice");
        var store = new Store();
        store.c.transcript =
                "[{\"role\":\"user\",\"text\":\"old"
                    + " question\",\"context\":{\"pageId\":17}},{\"role\":\"assistant\",\"text\":\"old"
                    + " answer\",\"sources\":[{\"kind\":\"PAGE\",\"pageId\":17,\"retrievedAt\":\"2026-10-08T10:00:00Z\"}]}]";
        var checked = new CountDownLatch(1);
        var gateway =
                new AssistantGateway(settings) {
                    @Override
                    public com.fasterxml.jackson.databind.JsonNode complete(
                            String model,
                            List<Map<String, Object>> messages,
                            List<Map<String, Object>> tools) {
                        String body = AssistantJson.write(messages);
                        assertTrue(body.contains("Historical turn context/evidence"));
                        assertTrue(body.contains("2026-10-08T10:00:00Z"));
                        assertTrue(body.contains("pageId"));
                        assertEquals(
                                1,
                                messages.stream()
                                        .filter(m -> "followup question".equals(m.get("content")))
                                        .count());
                        checked.countDown();
                        return AssistantJson.read("{\"content\":\"dated answer\"}");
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
            runs.start(
                    "c",
                    "followup question",
                    new AssistantTools.Context(null, false, Map.of(), List.of()));
            assertTrue(checked.await(2, TimeUnit.SECONDS));
        } finally {
            runs.close();
        }
    }

    @Test
    void changedScopeDuringGatewayWaitRejectsCompletion() throws Exception {
        AssistantConversationTest.login("alice");
        var store = new Store();
        var started = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var gateway =
                new AssistantGateway(settings) {
                    @Override
                    public com.fasterxml.jackson.databind.JsonNode complete(
                            String model, List<Map<String, Object>> m, List<Map<String, Object>> t)
                            throws InterruptedException {
                        started.countDown();
                        release.await();
                        return AssistantJson.read("{\"content\":\"must not persist\"}");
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
            runs.start(
                    "c", "fixture", new AssistantTools.Context(null, false, Map.of(), List.of()));
            assertTrue(started.await(2, TimeUnit.SECONDS));
            identity.scopeRevision = "revoked";
            release.countDown();
            // Closing waits for worker shutdown below; the answer can never append with the old
            // scope.
            assertTrue(rejected.await(2, TimeUnit.SECONDS));
            assertEquals(1, AssistantJson.array(store.c.transcript).size());
        } finally {
            runs.close();
        }
    }

    @Test
    void zeroReferencesNeverMeansNoUiSelectionAndNoRecordKeysTravel() throws Exception {
        AssistantConversationTest.login("alice");
        var store = new Store();
        var checked = new CountDownLatch(1);
        var gateway =
                new AssistantGateway(settings) {
                    @Override
                    public com.fasterxml.jackson.databind.JsonNode complete(
                            String model,
                            List<Map<String, Object>> messages,
                            List<Map<String, Object>> definitions) {
                        String body = AssistantJson.write(messages);
                        assertTrue(body.contains("never infer that the user marked no rows"));
                        assertTrue(
                                body.contains(
                                        "This does not establish whether rows are marked in the"
                                            + " UI"));
                        assertTrue(body.contains("selectedReferences"));
                        assertFalse(body.contains("rawSelectedRows"));
                        assertFalse(body.contains("private_card"));
                        checked.countDown();
                        return AssistantJson.read(
                                "{\"content\":\"No approved references supplied\"}");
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
            runs.start(
                    "c",
                    "Explain the selected record",
                    new AssistantTools.Context(null, false, Map.of(), List.of()));
            assertTrue(checked.await(2, TimeUnit.SECONDS));
            assertFalse(store.c.transcript.contains("rawSelectedRows"));
            assertFalse(store.c.transcript.contains("private_card"));
        } finally {
            runs.close();
        }
    }
}

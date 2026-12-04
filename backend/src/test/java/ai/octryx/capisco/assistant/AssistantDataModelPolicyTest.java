package ai.octryx.capisco.assistant;

import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class AssistantDataModelPolicyTest {
    @org.junit.jupiter.api.AfterEach
    void clearIdentity() {
        org.springframework.security.core.context.SecurityContextHolder.clearContext();
    }

    static String policy(String models) {
        return "{\"orders\":{\"keyColumns\":[\"id\"],\"fields\":[\"id\",\"score\"],\"sourceTable\":\"demo.events\""
                + models
                + "}}";
    }

    @Test
    void dataRulesDefaultOnlyToTheThreeUserAliasesAndValidateExplicitModels() {
        var p =
                new AssistantDataPolicy(
                        AssistantSafetyTest.settings(
                                "http://localhost/v1/chat/completions", "", true, policy("")));
        for (String alias : List.of("default", "reasoning", "local"))
            assertNotNull(p.require("orders", alias));
        assertThrows(AccessDeniedException.class, () -> p.require("orders", "fast"));
        var explicit =
                new AssistantDataPolicy(
                        AssistantSafetyTest.settings(
                                "http://localhost/v1/chat/completions",
                                "",
                                true,
                                policy(",\"allowedModels\":[\"reasoning\"]")));
        assertThrows(AccessDeniedException.class, () -> explicit.require("orders", "default"));
        assertNotNull(explicit.require("orders", "reasoning"));
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        new AssistantDataPolicy(
                                AssistantSafetyTest.settings(
                                        "http://localhost/v1/chat/completions",
                                        "",
                                        true,
                                        policy(",\"allowedModels\":[\"provider-id\"]"))));
        assertNotEquals(p.scopeToken(), explicit.scopeToken());
        assertNotEquals(
                p.scopeToken(),
                new AssistantDataPolicy(
                                AssistantSafetyTest.settings(
                                        "http://localhost/v1/chat/completions",
                                        "",
                                        true,
                                        policy("").replace("score", "status")))
                        .scopeToken());
    }

    @Test
    void deniedModelCannotReachPageDatasetOrRecordLookup() {
        AssistantConversationTest.login("alice");
        var p =
                new AssistantDataPolicy(
                        AssistantSafetyTest.settings(
                                "http://localhost/v1/chat/completions", "", true, policy("")));
        var settings =
                AssistantSafetyTest.settings(
                        "http://localhost/v1/chat/completions", "", true, "{}");
        var tools =
                new AssistantTools(
                        new AssistantConversationTest.Identity(),
                        settings,
                        null,
                        p,
                        null,
                        null,
                        null,
                        null,
                        List.of());
        var context =
                new AssistantTools.Context(
                        18L,
                        false,
                        Map.of(),
                        List.of(
                                new AssistantTools.Selection(
                                        "orders", Map.of("id", "private-key"))));
        assertThrows(AccessDeniedException.class, () -> tools.validateReferences(context, "fast"));
        assertDoesNotThrow(() -> tools.validateReferences(context, "default"));
        assertTrue(
                tools.definitions("fast").stream()
                        .noneMatch(d -> AssistantJson.write(d).contains("read_selection")));
    }

    @Test
    void recordHistoryCannotCrossAliasesAndLegacyEvidenceFailsClosed() {
        var history =
                AssistantJson.array(
                        "[{\"role\":\"user\",\"model\":{\"alias\":\"default\"},\"context\":{\"selectedReferences\":1,\"recordModels\":[\"default\"]}}]");
        assertDoesNotThrow(() -> AssistantRunService.requireHistoryModel(history, "default"));
        assertThrows(
                AccessDeniedException.class,
                () -> AssistantRunService.requireHistoryModel(history, "fast"));
        assertThrows(
                AccessDeniedException.class,
                () -> AssistantRunService.requireHistoryModel(history, "reasoning"));
        assertDoesNotThrow(
                () ->
                        AssistantRunService.requireHistoryModel(
                                AssistantJson.array("[{\"role\":\"assistant\",\"text\":\"42\"}]"),
                                "fast"));
        var controlled =
                AssistantJson.array(
                        "[{\"context\":{\"selectedReferences\":1,\"recordModels\":[\"default\",\"fast\"]},\"sources"
                                + "\":[{\"kind\":\"DATASET\",\"model\":\"default\",\"allowedModels\":[\"default\",\"fast\"]}]"
                                + "}]");
        assertDoesNotThrow(() -> AssistantRunService.requireHistoryModel(controlled, "fast"));
        assertThrows(
                AccessDeniedException.class,
                () -> AssistantRunService.requireHistoryModel(controlled, "local"));
        var settings =
                AssistantSafetyTest.settings(
                        "http://localhost/v1/chat/completions", "", true, policy(""));
        var tools =
                new AssistantTools(
                        new AssistantConversationTest.Identity(),
                        settings,
                        null,
                        new AssistantDataPolicy(settings),
                        null,
                        null,
                        null,
                        null,
                        List.of());
        assertThrows(
                AccessDeniedException.class,
                () ->
                        tools.validateHistorySource(
                                AssistantJson.read("{\"dataset\":\"orders\"}"), "default"));
        tools.setDataAuthorization(
                new AssistantDataAuthorization(null, null, null) {
                    @Override
                    public String stamp(String name) {
                        return "fixture-stamp";
                    }
                });
        assertDoesNotThrow(
                () ->
                        tools.validateHistorySource(
                                AssistantJson.read(
                                        "{\"dataset\":\"orders\",\"model\":\"default\",\"allowedModels\":[\"default\"],\"authorizat"
                                                + "ionStamp\":\"fixture-stamp\"}"),
                                "default"));
    }
}

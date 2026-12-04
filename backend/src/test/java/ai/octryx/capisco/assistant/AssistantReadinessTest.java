package ai.octryx.capisco.assistant;

import org.junit.jupiter.api.Test;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicInteger;
import static org.junit.jupiter.api.Assertions.*;

class AssistantReadinessTest {
    private static final String URL = "http://localhost:4000/v1/chat/completions";

    private static AssistantSettings settings(boolean enabled, boolean dataRoute, String key) {
        return new AssistantSettings(enabled, URL, key, "", true, "default", dataRoute, 5, 10, 7, "{}");
    }

    private static AssistantModelCatalog models(String aliases) { return new AssistantModelCatalog(aliases); }

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-03T12:00:00Z"), ZoneOffset.UTC);

    @Test
    void switchedOffIsNeverOffered() {
        var r = new AssistantReadiness(settings(false, true, "k"), models("default"), () -> true, CLOCK);
        assertEquals(AssistantReadiness.State.DISABLED, r.state());
        assertFalse(r.ready());
    }

    @Test
    void withoutDataRouteOrModelsItIsNotConfigured() {
        assertEquals(AssistantReadiness.State.NOT_CONFIGURED,
                new AssistantReadiness(settings(true, false, "k"), models("default"), () -> true, CLOCK).state());
        assertEquals(AssistantReadiness.State.NOT_CONFIGURED,
                new AssistantReadiness(settings(true, true, "k"), models(""), () -> true, CLOCK).state());
    }

    @Test
    void unreadableKeyFileIsNotConfigured() {
        var s = new AssistantSettings(true, URL, "", "/nonexistent/assistant-key", true, "default", true, 5, 10, 7, "{}");
        assertEquals(AssistantReadiness.State.NOT_CONFIGURED,
                new AssistantReadiness(s, models("default"), () -> true, CLOCK).state());
    }

    @Test
    void gatewayThatDoesNotAnswerIsUnreachable() {
        var r = new AssistantReadiness(settings(true, true, "k"), models("default"), () -> false, CLOCK);
        assertEquals(AssistantReadiness.State.UNREACHABLE, r.state());
        var failing = new AssistantReadiness(settings(true, true, "k"), models("default"),
                () -> { throw new IllegalStateException("boom"); }, CLOCK);
        assertEquals(AssistantReadiness.State.UNREACHABLE, failing.state());
    }

    @Test
    void readyGatewayIsCheckedOnlyOncePerCacheWindow() {
        var calls = new AtomicInteger();
        var r = new AssistantReadiness(settings(true, true, "k"), models("default"),
                () -> { calls.incrementAndGet(); return true; }, CLOCK);
        assertTrue(r.ready());
        assertTrue(r.ready());
        assertEquals(1, calls.get());
    }
}

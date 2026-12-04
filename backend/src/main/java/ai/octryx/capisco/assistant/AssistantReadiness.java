package ai.octryx.capisco.assistant;

import org.springframework.stereotype.Component;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.function.Supplier;

/**
 * Whether the assistant can really answer: switched on, a data route and a model approved, a key readable, the gateway up.
 * The gateway's {@code /v1/models} is probed with the same key and cached for a few minutes; only reachable yes/no is passed on.
 */
@Component
public class AssistantReadiness {
    public enum State { DISABLED, NOT_CONFIGURED, UNREACHABLE, READY }

    static final Duration CACHE_OK = Duration.ofMinutes(5);
    static final Duration CACHE_FAILED = Duration.ofMinutes(1);

    private final AssistantSettings settings;
    private final AssistantModelCatalog catalog;
    private final Supplier<Boolean> probe;
    private final Clock clock;
    private Boolean lastReachable;
    private Instant checkedAt = Instant.EPOCH;

    @org.springframework.beans.factory.annotation.Autowired
    public AssistantReadiness(AssistantSettings settings, AssistantModelCatalog catalog) {
        this(settings, catalog, null, Clock.systemUTC());
    }

    AssistantReadiness(AssistantSettings settings, AssistantModelCatalog catalog, Supplier<Boolean> probe, Clock clock) {
        this.settings = settings;
        this.catalog = catalog;
        this.probe = probe != null ? probe : this::probeGateway;
        this.clock = clock;
    }

    public State state() {
        if (!settings.enabled()) return State.DISABLED;
        if (!settings.dataRouteApproved() || catalog.approved().isEmpty() || !keyReadable()) return State.NOT_CONFIGURED;
        return reachable() ? State.READY : State.UNREACHABLE;
    }

    public boolean ready() { return state() == State.READY; }

    private boolean keyReadable() {
        try { return !settings.key().isBlank(); } catch (RuntimeException e) { return false; }
    }

    private synchronized boolean reachable() {
        Instant now = clock.instant();
        Duration ttl = Boolean.TRUE.equals(lastReachable) ? CACHE_OK : CACHE_FAILED;
        if (lastReachable == null || now.isAfter(checkedAt.plus(ttl))) {
            boolean ok;
            try { ok = Boolean.TRUE.equals(probe.get()); } catch (RuntimeException e) { ok = false; }
            lastReachable = ok;
            checkedAt = now;
        }
        return lastReachable;
    }

    private boolean probeGateway() {
        try {
            String chat = settings.gatewayUrl();
            URI models = URI.create(chat.substring(0, chat.length() - "/chat/completions".length()) + "/models");
            HttpClient client = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER)
                    .connectTimeout(Duration.ofSeconds(5)).build();
            HttpRequest request = HttpRequest.newBuilder(models).timeout(Duration.ofSeconds(5))
                    .header("Authorization", "Bearer " + settings.key()).GET().build();
            int status = client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
            return status >= 200 && status < 300;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        } catch (Exception e) {
            return false;
        }
    }
}

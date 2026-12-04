package ai.octryx.capisco.assistant;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.net.URI;

/** One explicitly approved gateway route. No SDK, discovery, or fallback route. */
@Component
public record AssistantSettings(
        @Value("${APP_ASSISTANT_ENABLED:false}") boolean enabled,
        @Value("${APP_ASSISTANT_GATEWAY_URL:}") String gatewayUrl,
        @Value("${APP_ASSISTANT_GATEWAY_API_KEY:}") String apiKey,
        @Value("${APP_ASSISTANT_GATEWAY_API_KEY_FILE:}") String apiKeyFile,
        @Value("${APP_ASSISTANT_ALLOW_HTTP_GATEWAY:false}") boolean allowHttpGateway,
        @Value("${APP_ASSISTANT_MODEL:}") String model,
        @Value("${APP_ASSISTANT_DATA_ROUTE_APPROVED:false}") boolean dataRouteApproved,
        @Value("${APP_ASSISTANT_TIMEOUT_SECONDS:600}") int timeoutSeconds,
        @Value("${APP_ASSISTANT_RUN_TIMEOUT_SECONDS:900}") int runTimeoutSeconds,
        @Value("${APP_ASSISTANT_RETENTION_DAYS:7}") int retentionDays,
        @Value("${APP_ASSISTANT_DATA_POLICY:{}}") String dataPolicy) {
    public AssistantSettings {
        if (timeoutSeconds < 5
                || timeoutSeconds > 900
                || runTimeoutSeconds < timeoutSeconds
                || runTimeoutSeconds > 1200
                || retentionDays < 1
                || retentionDays > 30)
            throw new IllegalArgumentException("Assistant limits out of range");
        if (enabled) {
            URI u = URI.create(gatewayUrl);
            boolean local = "localhost".equals(u.getHost()) || "127.0.0.1".equals(u.getHost());
            if (u.getHost() == null
                    || u.getUserInfo() != null
                    || u.getQuery() != null
                    || u.getFragment() != null
                    || !("https".equals(u.getScheme())
                            || (local || allowHttpGateway) && "http".equals(u.getScheme()))
                    || !u.getPath().endsWith("/v1/chat/completions")
                    || apiKey.isBlank() && apiKeyFile.isBlank())
                throw new IllegalArgumentException(
                        "Assistant requires a fixed HTTPS gateway and server secret");
        }
    }

    public String key() {
        if (apiKeyFile.isBlank()) return apiKey;
        try {
            var path = java.nio.file.Path.of(apiKeyFile);
            if (java.nio.file.Files.size(path) > 8192)
                throw new IllegalStateException("assistant.gatewayUnavailable");
            String key = java.nio.file.Files.readString(path).trim();
            if (key.isBlank()) throw new IllegalStateException("assistant.gatewayUnavailable");
            return key;
        } catch (java.io.IOException e) {
            throw new IllegalStateException("assistant.gatewayUnavailable");
        }
    }

    public void requireReady() {
        if (!enabled) throw new IllegalStateException("assistant.disabled");
    }

    public void requireDataRoute() {
        requireReady();
        if (!dataRouteApproved)
            throw new org.springframework.security.access.AccessDeniedException(
                    "assistant.dataRouteBlocked");
    }

    @Override
    public String toString() {
        return "AssistantSettings[enabled=" + enabled + ", secret=redacted]";
    }
}

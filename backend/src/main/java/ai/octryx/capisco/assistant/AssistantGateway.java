package ai.octryx.capisco.assistant;

import org.springframework.stereotype.Component;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import com.fasterxml.jackson.databind.JsonNode;

/**
 * Fixed endpoint, one attempt, no redirect, no fallback. Provider error bodies are never exposed.
 */
@Component
public class AssistantGateway {
    private final AssistantSettings settings;
    private final HttpClient client =
            HttpClient.newBuilder()
                    .followRedirects(HttpClient.Redirect.NEVER)
                    .connectTimeout(Duration.ofSeconds(10))
                    .build();

    public AssistantGateway(AssistantSettings settings) {
        this.settings = settings;
    }

    public JsonNode complete(
            String model, List<Map<String, Object>> messages, List<Map<String, Object>> tools)
            throws InterruptedException {
        return send(model, messages, tools, 2400, 0.2);
    }

    /**
     * A plain text answer without tools, for platform services (e.g. the machine translator) that
     * need their own output limit and temperature. Same route, same checks, same limits as the
     * assistant.
     */
    public String completeText(
            String model, List<Map<String, Object>> messages, int maxTokens, double temperature)
            throws InterruptedException {
        if (maxTokens < 1 || maxTokens > 8000)
            throw new IllegalArgumentException("maxTokens out of range");
        return send(model, messages, List.of(), maxTokens, temperature).path("content").asText("");
    }

    private JsonNode send(
            String model,
            List<Map<String, Object>> messages,
            List<Map<String, Object>> tools,
            int maxTokens,
            double temperature)
            throws InterruptedException {
        settings.requireDataRoute();
        var body = new LinkedHashMap<String, Object>();
        body.put("model", AssistantModelCatalog.model(model).alias());
        body.put("messages", messages);
        if (AssistantModelCatalog.model(model).supportsTemperature())
            body.put("temperature", temperature);
        body.put("max_tokens", maxTokens);
        body.put("stream", false);
        if (!tools.isEmpty()) {
            body.put("tools", tools);
            body.put("tool_choice", "auto");
            body.put("parallel_tool_calls", false);
        }
        var request =
                HttpRequest.newBuilder(URI.create(settings.gatewayUrl()))
                        .timeout(Duration.ofSeconds(settings.timeoutSeconds()))
                        .header("Authorization", "Bearer " + settings.key())
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(AssistantJson.write(body)))
                        .build();
        var pending = client.sendAsync(request, info -> new LimitedBody());
        try {
            var response =
                    pending.get(settings.timeoutSeconds(), java.util.concurrent.TimeUnit.SECONDS);
            if (response.statusCode() != 200)
                throw new IllegalStateException("assistant.gatewayUnavailable");
            JsonNode envelope =
                    AssistantJson.read(
                            new String(response.body(), java.nio.charset.StandardCharsets.UTF_8));
            if ("length".equals(envelope.path("choices").path(0).path("finish_reason").asText()))
                throw new IllegalStateException("assistant.responseLimit");
            JsonNode message = envelope.path("choices").path(0).path("message");
            validateMessage(message);
            return message;
        } catch (InterruptedException e) {
            pending.cancel(true);
            throw e;
        } catch (java.util.concurrent.TimeoutException
                | java.util.concurrent.ExecutionException e) {
            pending.cancel(true);
            throw new IllegalStateException("assistant.gatewayUnavailable");
        }
    }

    static void validateMessage(JsonNode message) {
        if (!message.isObject()
                || message.has("role") && !"assistant".equals(message.path("role").asText()))
            invalid();
        var calls = message.path("tool_calls");
        if (!calls.isMissingNode() && !calls.isNull() && !calls.isArray()) invalid();
        if (calls.isArray() && calls.size() > 4) invalid();
        if (calls.isArray())
            for (var call : calls) {
                if (!"function".equals(call.path("type").asText())
                        || !call.path("id").isTextual()
                        || call.path("id").asText().isBlank()
                        || call.path("id").asText().length() > 128
                        || !call.path("function").path("name").isTextual()
                        || call.path("function").path("name").asText().isBlank()
                        || call.path("function").path("name").asText().length() > 64
                        || !call.path("function").path("arguments").isTextual()
                        || call.path("function").path("arguments").asText().length() > 12000)
                    invalid();
            }
        if (!message.path("content").isTextual() && !(calls.isArray() && !calls.isEmpty()))
            invalid();
        ((com.fasterxml.jackson.databind.node.ObjectNode) message).put("role", "assistant");
    }

    private static void invalid() {
        throw new IllegalStateException("assistant.invalidGatewayResponse");
    }

    private static final class LimitedBody implements HttpResponse.BodySubscriber<byte[]> {
        private final HttpResponse.BodySubscriber<byte[]> delegate =
                HttpResponse.BodySubscribers.ofByteArray();
        private java.util.concurrent.Flow.Subscription subscription;
        private int size;

        public java.util.concurrent.CompletionStage<byte[]> getBody() {
            return delegate.getBody();
        }

        public void onSubscribe(java.util.concurrent.Flow.Subscription s) {
            subscription = s;
            delegate.onSubscribe(s);
        }

        public void onNext(List<java.nio.ByteBuffer> buffers) {
            for (var buffer : buffers) size += buffer.remaining();
            if (size > 262144) {
                subscription.cancel();
                delegate.onError(new java.io.IOException("response limit"));
            } else delegate.onNext(buffers);
        }

        public void onError(Throwable e) {
            delegate.onError(e);
        }

        public void onComplete() {
            delegate.onComplete();
        }
    }
}

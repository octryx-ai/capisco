package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.connector.ConnectorRegistry;
import ai.octryx.capisco.datamanagement.serviceconnection.ServiceConnection;
import ai.octryx.capisco.datamanagement.serviceconnection.ServiceConnectionRepository;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.connector.ConnectorResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Executes the HTTP requests of service nodes through the shared connector HTTP client: installation egress
 * policy, no redirects, bounded time and size. With a managed connection the node gives only a path, so the
 * connection's secret never goes to another host.
 */
@Service
public class HttpServiceClient {

    private static final Logger logger = LoggerFactory.getLogger(HttpServiceClient.class);
    /** Failures a retry cannot fix. */
    private static final Set<String> FINAL_ERRORS = Set.of("policyDenied", "invalidParams", "responseTooLarge", "misconfigured");

    @Autowired
    private ConnectorRegistry connectorRegistry;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ServiceConnectionRepository connections;

    /** Resolves ${NAME} in connection addresses and secrets. */
    @Autowired
    private EnvironmentVariableService variables;

    /**
     * Runs the configured request. With a named connection, address and authentication come from the
     * administration, so no key ever has to live in a (versioned) flow.
     */
    @SuppressWarnings("unchecked")
    public ServiceResponse executeRequest(Map<String, Object> config, Map<String, Object> context) {
        Instant startTime = Instant.now();
        try {
            String template = (String) config.get("url");
            String method = ((String) config.getOrDefault("method", "GET")).toUpperCase();
            Map<String, String> headers = HttpRequestTemplating.resolveHeaders(
                    (Map<String, String>) config.get("headers"), context);
            Object requestBody = HttpRequestTemplating.resolveVariables(config.get("requestBody"), context);
            Integer retries = (Integer) config.getOrDefault("retries", 0);
            List<Integer> expectedStatusCodes = (List<Integer>) config.get("expectedStatusCodes");
            Map<String, String> responseMapping = (Map<String, String>) config.get("responseMapping");
            Map<String, String> errorMapping = (Map<String, String>) config.get("errorMapping");

            String url = HttpRequestTemplating.resolveUrl(template, context);
            Duration limit = null;
            URI base = null;
            String connection = config.get("connection") != null
                    ? String.valueOf(config.get("connection")).trim() : null;
            if (connection != null && !connection.isBlank()) {
                ServiceConnection v = connections.findByName(connection).orElse(null);
                if (v == null) {
                    return ServiceResponse.error("Service connection '" + connection + "' is not configured");
                }
                if (!v.isActive()) {
                    return ServiceResponse.error("Service connection '" + connection + "' is switched off");
                }
                if (HttpRequestTemplating.isAbsolute(template)) {
                    return ServiceResponse.error("With service connection '" + connection
                            + "' the address must be a path, not a full URL");
                }
                base = connectorRegistry.policy().approve(variables.resolve(v.getBaseUrl()));
                url = HttpRequestTemplating.resolveAddress(base.toString(), url);
                headers = withSignIn(headers, v);
                if (v.getTimeoutMs() != null && v.getTimeoutMs() > 0) limit = Duration.ofMillis(v.getTimeoutMs());
            }

            if (config.get("queryParams") instanceof Map<?, ?> query && !query.isEmpty()) {
                url = HttpRequestTemplating.withQuery(url, query, context);
            }
            URI uri = URI.create(url);
            if (base != null && (!base.getHost().equalsIgnoreCase(uri.getHost()) || base.getPort() != uri.getPort())) {
                return ServiceResponse.error("The address left service connection '" + connection + "'");
            }

            logger.debug("Executing HTTP {} request to: {}", method, uri);
            byte[] body = null;
            if (requestBody != null) {
                body = requestBody instanceof String text ? text.getBytes(StandardCharsets.UTF_8)
                        : objectMapper.writeValueAsBytes(requestBody);
                if (headers.keySet().stream().noneMatch(h -> h.equalsIgnoreCase("Content-Type"))) {
                    headers.put("Content-Type", "application/json");
                }
            }

            ServiceResponse response = executeWithRetries(method, uri, headers, body, limit, retries, expectedStatusCodes);

            if (response.isSuccess() && responseMapping != null && !responseMapping.isEmpty()) {
                Object mappedData = HttpRequestTemplating.applyResponseMapping(response.getData(), responseMapping);
                response = ServiceResponse.success(mappedData, response.getStatusCode());
            }
            if (!response.isSuccess() && errorMapping != null && !errorMapping.isEmpty()) {
                String mappedError = errorMapping.get(String.valueOf(response.getStatusCode()));
                if (mappedError != null) {
                    response = ServiceResponse.error(mappedError, response.getStatusCode());
                }
            }

            Duration executionTime = Duration.between(startTime, Instant.now());
            response.setExecutionTimeMs(executionTime.toMillis());
            logger.debug("HTTP request completed in {}ms with status: {}",
                    executionTime.toMillis(), response.getStatusCode());
            return response;
        } catch (Exception e) {
            Duration executionTime = Duration.between(startTime, Instant.now());
            logger.warn("HTTP request failed after {}ms: {}", executionTime.toMillis(), e.getMessage());
            ServiceResponse errorResponse = ServiceResponse.error("HTTP request failed: " + e.getMessage());
            errorResponse.setExecutionTimeMs(executionTime.toMillis());
            return errorResponse;
        }
    }

    private Map<String, String> withSignIn(Map<String, String> requestHeaders, ServiceConnection v) {
        Map<String, String> allEntries = new HashMap<>(requestHeaders);
        String secret = variables.resolve(v.getSecret());
        switch (v.getAuthMode()) {
            case HEADER -> {
                if (v.getHeaderName() != null && !v.getHeaderName().isBlank() && secret != null) {
                    allEntries.put(v.getHeaderName(), secret);
                }
            }
            case BEARER -> {
                if (secret != null) allEntries.put("Authorization", "Bearer " + secret);
            }
            case BASIC -> {
                String raw = (v.getUsername() == null ? "" : v.getUsername()) + ":"
                        + (secret == null ? "" : secret);
                allEntries.put("Authorization", "Basic "
                        + Base64.getEncoder().encodeToString(raw.getBytes(StandardCharsets.UTF_8)));
            }
            case NONE -> { }
        }
        return allEntries;
    }

    /**
     * Retries with linear backoff on HTTP and connection errors; policy refusals are final.
     * A status listed in expectedStatusCodes is a regular answer, even when it is 3xx/4xx/5xx.
     */
    private ServiceResponse executeWithRetries(String method, URI uri, Map<String, String> headers, byte[] body,
                                               Duration limit, Integer retries, List<Integer> expectedStatusCodes) {
        int maxAttempts = (retries != null ? retries : 0) + 1;
        ServiceResponse last = ServiceResponse.error("No attempt made");
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                ConnectorResponse answer = connectorRegistry.http()
                        .exchange(connectorRegistry.policy(), method, uri, headers, body, limit);
                int status = answer.status();
                boolean expected = expectedStatusCodes != null && expectedStatusCodes.contains(status);
                if (expected || (status >= 200 && status < 300
                        && (expectedStatusCodes == null || expectedStatusCodes.isEmpty()))) {
                    return ServiceResponse.success(parseBody(answer.text()), status);
                }
                logger.warn("HTTP request attempt {} answered with status {}", attempt, status);
                last = ServiceResponse.error(status >= 200 && status < 300
                        ? "Unexpected status code: " + status : "HTTP " + status, status);
                if (status < 400) return last;
            } catch (ConnectorException e) {
                logger.warn("HTTP request attempt {} failed: {}", attempt, e.getMessage());
                last = ServiceResponse.error(("timeout".equals(e.code()) ? "Request timed out: " : "Connection failed: ")
                        + e.getMessage(), "timeout".equals(e.code()) ? 408 : null);
                if (FINAL_ERRORS.contains(e.code())) return last;
            }
            if (attempt < maxAttempts && !backOff(attempt)) {
                return ServiceResponse.error("Request interrupted");
            }
        }
        return last;
    }

    /** The body as JSON when it parses, otherwise the raw text. */
    private Object parseBody(String body) {
        if (body == null || body.isEmpty()) return null;
        try {
            return objectMapper.readValue(body, Object.class);
        } catch (Exception notJson) {
            return body;
        }
    }

    private static boolean backOff(int attempt) {
        try {
            Thread.sleep(1000L * attempt);
            return true;
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /** Result of an HTTP service call. */
    public static class ServiceResponse {
        private final boolean success;
        private final Object data;
        private final String errorMessage;
        private final Integer statusCode;
        private Long executionTimeMs;

        private ServiceResponse(boolean success, Object data, String errorMessage, Integer statusCode) {
            this.success = success;
            this.data = data;
            this.errorMessage = errorMessage;
            this.statusCode = statusCode;
        }

        public static ServiceResponse success(Object data, Integer statusCode) {
            return new ServiceResponse(true, data, null, statusCode);
        }

        public static ServiceResponse error(String errorMessage, Integer statusCode) {
            return new ServiceResponse(false, null, errorMessage, statusCode);
        }

        public static ServiceResponse error(String errorMessage) {
            return new ServiceResponse(false, null, errorMessage, null);
        }

        public boolean isSuccess() {
            return success;
        }

        public Object getData() {
            return data;
        }

        public String getErrorMessage() {
            return errorMessage;
        }

        public Integer getStatusCode() {
            return statusCode;
        }

        public Long getExecutionTimeMs() {
            return executionTimeMs;
        }

        public ServiceResponse setExecutionTimeMs(Long executionTimeMs) {
            this.executionTimeMs = executionTimeMs;
            return this;
        }
    }
}

package ai.octryx.capisco.moduleapi.connector;

import java.util.List;
import java.util.Map;

/**
 * A validated target as the host hands it to a connector: an approved origin with its login. The connector reaches
 * it only through {@link #send}; it never builds a client, follows a redirect or reads a credential itself.
 */
public interface ConnectorTarget {

    /** The target's name, the middle part of {@code connector.<target>.<operation>}. */
    String targetRef();

    /**
     * Connector-specific configuration of the target, one entry per declared operation, as plain JSON values (maps,
     * lists, strings, numbers, booleans). Empty when none is declared.
     */
    List<Map<String, Object>> operations();

    AuthMode authMode();

    /**
     * One HTTP call with the target's login; {@code pathAndQuery} starts with "/" and is appended to the base path.
     * The host enforces the installation policy, no redirects, a time and a size limit, and reports failures as
     * {@link ConnectorException} ({@code timeout}, {@code unavailable}, {@code responseTooLarge} ...).
     */
    ConnectorResponse send(String method, String pathAndQuery, byte[] body);

    /**
     * Like {@link #send(String, String, byte[])}, but with an explicit {@code Authorization} value instead of the
     * target's login: {@code ""} = none (e.g. a token exchange that carries its credentials in the body).
     */
    ConnectorResponse send(String method, String pathAndQuery, byte[] body, String authorization);

    /**
     * Like {@link #send(String, String, byte[])}, with extra request headers of the operation (e.g. an idempotency
     * key). The host refuses headers that carry the login, the framing or the content negotiation; a host without
     * support refuses any non-empty map.
     */
    default ConnectorResponse sendWithHeaders(String method, String pathAndQuery, byte[] body, Map<String, String> headers) {
        if (headers != null && !headers.isEmpty()) throw ConnectorException.misconfigured("Extra headers are not supported");
        return send(method, pathAndQuery, body);
    }
}

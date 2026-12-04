package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.connector.ConnectorResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;

/**
 * Server-side calls to configured addresses (approval actions, notification channels) through the shared
 * connector client. Policy check, pinned name lookup, no redirects and the size cap are the same as for
 * workflow HTTP nodes.
 */
@Component
public class OutboundHttp {

    private final ConnectorPolicy policy;
    private final ConnectorHttp http;

    @Autowired
    public OutboundHttp(ConnectorRegistry registry) {
        this(registry.policy(), registry.http());
    }

    public OutboundHttp(ConnectorPolicy policy, ConnectorHttp http) {
        this.policy = policy;
        this.http = http;
    }

    /** Sends one request to an absolute http(s) address; refusals and transport errors are ConnectorExceptions. */
    public ConnectorResponse send(String method, String url, Map<String, String> headers, byte[] body, Duration limit) {
        return http.exchange(policy, method.toUpperCase(Locale.ROOT), absolute(url), headers, body, limit);
    }

    /** True for a 2xx answer. */
    public static boolean ok(ConnectorResponse answer) {
        return answer.status() >= 200 && answer.status() < 300;
    }

    /** Parses an absolute http(s) address; relative paths and other schemes are refused. */
    public static URI absolute(String url) {
        URI uri;
        try {
            uri = URI.create(url == null ? "" : url.trim());
        } catch (IllegalArgumentException e) {
            throw invalid("The address is not a valid URL");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!uri.isAbsolute() || uri.getHost() == null || !(scheme.equals("http") || scheme.equals("https"))) {
            throw invalid("Only absolute http(s) addresses are allowed");
        }
        return uri;
    }

    private static ConnectorException invalid(String message) {
        return new ConnectorException(HttpStatus.BAD_REQUEST.value(), "invalidParams", message);
    }
}

package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.connector.ConnectorResponse;
import org.springframework.http.HttpStatus;

import org.apache.hc.client5.http.DnsResolver;
import org.apache.hc.client5.http.classic.methods.HttpUriRequestBase;
import org.apache.hc.client5.http.config.ConnectionConfig;
import org.apache.hc.client5.http.config.RequestConfig;
import org.apache.hc.client5.http.impl.classic.CloseableHttpClient;
import org.apache.hc.client5.http.impl.classic.HttpClients;
import org.apache.hc.client5.http.impl.io.PoolingHttpClientConnectionManagerBuilder;
import org.apache.hc.core5.http.ClassicHttpResponse;
import org.apache.hc.core5.http.Header;
import org.apache.hc.core5.http.HttpEntity;
import org.apache.hc.core5.http.io.entity.ByteArrayEntity;
import org.apache.hc.core5.util.Timeout;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.net.InetAddress;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * The one way connectors and workflow HTTP nodes reach a target: no redirects, no proxy, bounded time and
 * answer size, and the name resolved once through the installation policy - the connection goes to exactly
 * the checked address (SNI and Host keep the name). Logins are read at call time, never logged or returned.
 */
public class ConnectorHttp {

    static final int CREDENTIAL_MAX_BYTES = 8192;
    private static final Pattern HEADER_NAME = Pattern.compile("[A-Za-z][A-Za-z0-9-]{0,63}");
    private static final Set<String> RESERVED_HEADERS = Set.of("host", "content-length", "connection", "transfer-encoding",
            "upgrade", "expect", "cookie", "proxy-authorization");
    /** Set by the client itself; a flow must not override them. */
    private static final Set<String> FRAMING_HEADERS = Set.of("host", "content-length", "transfer-encoding",
            "connection", "upgrade", "expect", "te", "trailer", "keep-alive", "proxy-authorization");
    private static final Object UNCHECKED = new Object();

    private final Duration connectTimeout;
    private final Duration timeout;
    private final int maxResponseBytes;
    private final Map<Object, CloseableHttpClient> clients = new ConcurrentHashMap<>();

    public ConnectorHttp(Duration connectTimeout, Duration timeout, int maxResponseBytes) {
        this.connectTimeout = connectTimeout;
        this.timeout = timeout;
        this.maxResponseBytes = maxResponseBytes;
    }

    public Duration timeout() {
        return timeout;
    }

    /** {@code pathAndQuery} is appended to the target's base path; it must start with "/". */
    public ConnectorResponse send(ResolvedTarget target, String method, String pathAndQuery, byte[] body) {
        return send(target, method, pathAndQuery, body, null);
    }

    /**
     * Like {@link #send(ResolvedTarget, String, String, byte[])}, but with an explicit
     * {@code Authorization} value instead of the target's login: {@code null} = the target's
     * login, {@code ""} = none (e.g. a token exchange that carries its credentials in the body).
     * Origin, policy, timeout and size limits are the same.
     */
    public ConnectorResponse send(ResolvedTarget target, String method, String pathAndQuery, byte[] body, String authorization) {
        return send(target, method, pathAndQuery, body, authorization, Map.of());
    }

    /**
     * As above, plus the operation's own headers. They may not replace a header the call already sets (login,
     * content negotiation) nor be a framing, cookie or authorization header.
     */
    public ConnectorResponse send(ResolvedTarget target, String method, String pathAndQuery, byte[] body, String authorization,
                                  Map<String, String> extra) {
        if (pathAndQuery == null || !pathAndQuery.startsWith("/") || pathAndQuery.startsWith("//") || pathAndQuery.contains("/../")) {
            throw new ConnectorException(HttpStatus.BAD_REQUEST.value(), "invalidParams", "Invalid path");
        }
        String base = target.baseUri().toString().replaceAll("/+$", "");
        URI uri = URI.create(base + pathAndQuery);
        if (!uri.getHost().equals(target.baseUri().getHost()) || uri.getPort() != target.baseUri().getPort()) {
            throw new ConnectorException(HttpStatus.BAD_REQUEST.value(), "invalidParams", "Path left the target");
        }
        Duration limit = timeout;
        if (target.service() != null && target.service().timeoutMs() != null && target.service().timeoutMs() > 0) {
            limit = Duration.ofMillis(Math.max(1000, Math.min(target.service().timeoutMs(), timeout.toMillis())));
        }
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Accept", "application/json");
        if (body != null) headers.put("Content-Type", "application/json");
        if (authorization != null) {
            if (!authorization.isEmpty()) {
                if (authorization.contains("\n") || authorization.contains("\r")) throw ConnectorException.misconfigured("Invalid authorization");
                headers.put("Authorization", authorization);
            }
        } else if (target.service() != null) authorize(target.service(), headers);
        else authorize(target.credential(), headers);
        if (extra != null) {
            var taken = new java.util.HashSet<String>();
            headers.keySet().forEach(h -> taken.add(h.toLowerCase(java.util.Locale.ROOT)));
            extra.forEach((name, value) -> {
                if (!validHeaderName(name) || "authorization".equalsIgnoreCase(name) || !taken.add(name.toLowerCase(java.util.Locale.ROOT))) {
                    throw ConnectorException.misconfigured("Header " + name + " is not allowed");
                }
                headers.put(name, value);
            });
        }
        return execute(target.policy(), method, uri, headers, body, limit);
    }

    /**
     * One request to a full address (workflow HTTP node): the address is checked against the policy first,
     * then sent like {@link #send}. Framing headers are dropped; values with line breaks are refused.
     */
    public ConnectorResponse exchange(ConnectorPolicy policy, String method, URI uri, Map<String, String> headers,
                                      byte[] body, Duration limit) {
        if (policy == null) throw ConnectorException.misconfigured("No egress policy");
        Map<String, String> allowed = new LinkedHashMap<>();
        headers.forEach((name, value) -> {
            if (name != null && !FRAMING_HEADERS.contains(name.toLowerCase(java.util.Locale.ROOT))) allowed.put(name, value);
        });
        Duration bounded = limit == null || limit.isNegative() || limit.isZero() || limit.compareTo(timeout) > 0 ? timeout : limit;
        return execute(policy, method, uri, allowed, body, bounded);
    }

    private ConnectorResponse execute(ConnectorPolicy policy, String method, URI uri, Map<String, String> headers,
                                      byte[] body, Duration limit) {
        if (policy != null) policy.approveRequest(uri);
        HttpUriRequestBase request = new HttpUriRequestBase(method, uri);
        request.setConfig(RequestConfig.custom().setRedirectsEnabled(false)
                .setResponseTimeout(Timeout.of(limit)).setConnectionRequestTimeout(Timeout.of(limit)).build());
        headers.forEach((name, value) -> {
            if (value == null || value.contains("\n") || value.contains("\r")) {
                throw new ConnectorException(HttpStatus.BAD_REQUEST.value(), "invalidParams", "Invalid header " + name);
            }
            request.setHeader(name, value);
        });
        if (body != null) request.setEntity(new ByteArrayEntity(body, null));
        long deadline = System.nanoTime() + limit.toNanos();
        try (ClassicHttpResponse response = client(policy).executeOpen(null, request, null)) {
            HttpEntity entity = response.getEntity();
            byte[] bytes = entity == null ? new byte[0] : read(entity.getContent(), request, deadline);
            Header type = response.getFirstHeader("Content-Type");
            return new ConnectorResponse(response.getCode(), type == null ? "" : type.getValue(), bytes);
        } catch (ConnectorException e) {
            throw e;
        } catch (PolicyDenial e) {
            throw e.denial;
        } catch (SocketTimeoutException e) {
            throw timedOut();
        } catch (InterruptedIOException e) {
            Thread.currentThread().interrupt();
            throw new ConnectorException(HttpStatus.SERVICE_UNAVAILABLE.value(), "unavailable", "Interrupted");
        } catch (IOException e) {
            if (e.getCause() instanceof ConnectorException ce) throw ce;
            throw new ConnectorException(HttpStatus.SERVICE_UNAVAILABLE.value(), "unavailable", "The target cannot be reached");
        }
    }

    /** Reads at most maxResponseBytes before the deadline; otherwise the connection is dropped, not drained. */
    private byte[] read(InputStream in, HttpUriRequestBase request, long deadline) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int n;
        while ((n = in.read(buffer)) != -1) {
            out.write(buffer, 0, n);
            if (out.size() > maxResponseBytes) {
                request.cancel();
                throw new ConnectorException(HttpStatus.BAD_GATEWAY.value(), "responseTooLarge", "Answer exceeds " + maxResponseBytes + " bytes");
            }
            if (System.nanoTime() > deadline) {
                request.cancel();
                throw timedOut();
            }
        }
        return out.toByteArray();
    }

    private CloseableHttpClient client(ConnectorPolicy policy) {
        return clients.computeIfAbsent(policy == null ? UNCHECKED : policy, key -> HttpClients.custom()
                .setConnectionManager(PoolingHttpClientConnectionManagerBuilder.create()
                        .setDnsResolver(new PolicyResolver(policy))
                        .setDefaultConnectionConfig(ConnectionConfig.custom()
                                .setConnectTimeout(Timeout.of(connectTimeout)).setSocketTimeout(Timeout.of(timeout)).build())
                        .setMaxConnTotal(64).setMaxConnPerRoute(16).build())
                .disableRedirectHandling().disableAutomaticRetries().disableCookieManagement()
                .disableAuthCaching().disableContentCompression().build());
    }

    private static ConnectorException timedOut() {
        return new ConnectorException(HttpStatus.GATEWAY_TIMEOUT.value(), "timeout", "The target did not answer in time");
    }

    /** Name lookup through the policy: the addresses it checked are the ones the socket connects to. */
    private record PolicyResolver(ConnectorPolicy policy) implements DnsResolver {
        @Override
        public InetAddress[] resolve(String host) throws UnknownHostException {
            if (policy == null) return InetAddress.getAllByName(host);
            try {
                return policy.resolve(host);
            } catch (ConnectorException e) {
                throw new PolicyDenial(e);
            }
        }

        @Override
        public String resolveCanonicalHostname(String host) {
            return host;
        }
    }

    /** Carries a policy refusal through the HTTP client, which only lets IO exceptions out of name lookup. */
    private static final class PolicyDenial extends UnknownHostException {
        private final transient ConnectorException denial;

        PolicyDenial(ConnectorException denial) {
            super(denial.getMessage());
            this.denial = denial;
        }
    }

    static void authorize(ConnectorContract.CredentialConfig c, Map<String, String> request) {
        if (c == null || c.authMode() == AuthMode.NONE) return;
        switch (c.authMode()) {
            case BEARER_FILE -> request.put("Authorization", "Bearer " + secret(c.tokenFile()));
            case BASIC_FILES -> request.put("Authorization", "Basic " + Base64.getEncoder().encodeToString(
                    (secret(c.usernameFile()) + ":" + secret(c.passwordFile())).getBytes(StandardCharsets.UTF_8)));
            case HEADER_FILE -> request.put(c.headerName(), secret(c.headerFile()));
            default -> throw ConnectorException.misconfigured("Unsupported auth mode");
        }
    }

    /** Login of a platform target: from its service connection, secret fetched only now. */
    static void authorize(ConnectorContract.ServiceAuth s, Map<String, String> request) {
        if (s.mode() == AuthMode.NONE) return;
        String secret;
        try {
            secret = s.secret() == null ? null : s.secret().get();
        } catch (RuntimeException e) {
            secret = null;
        }
        if (secret == null || secret.isBlank() || secret.contains("\n") || secret.contains("\r")) {
            throw new ConnectorException(HttpStatus.SERVICE_UNAVAILABLE.value(), "credentialUnavailable", "The service connection has no usable secret");
        }
        switch (s.mode()) {
            case BEARER -> request.put("Authorization", "Bearer " + secret);
            case BASIC -> request.put("Authorization", "Basic " + Base64.getEncoder().encodeToString(
                    ((s.username() == null ? "" : s.username()) + ":" + secret).getBytes(StandardCharsets.UTF_8)));
            case HEADER -> {
                if (!validHeaderName(s.headerName())) throw ConnectorException.misconfigured("Header name not allowed");
                request.put(s.headerName(), secret);
            }
            default -> throw ConnectorException.misconfigured("Unsupported auth mode");
        }
    }

    static boolean validHeaderName(String name) {
        return name != null && HEADER_NAME.matcher(name).matches() && !RESERVED_HEADERS.contains(name.toLowerCase());
    }

    /** Reads one secret file: at most 8 KiB, one line, not blank. The value never leaves this class. */
    static String secret(String file) {
        try {
            if (file == null || file.isBlank()) throw new IllegalStateException();
            Path path = Path.of(file);
            try (InputStream in = Files.newInputStream(path)) {
                byte[] bytes = in.readNBytes(CREDENTIAL_MAX_BYTES + 1);
                if (bytes.length > CREDENTIAL_MAX_BYTES) throw new IllegalStateException();
                String value = new String(bytes, StandardCharsets.UTF_8).strip();
                if (value.isEmpty() || value.contains("\n") || value.contains("\r")) throw new IllegalStateException();
                return value;
            }
        } catch (Exception e) {
            throw new ConnectorException(HttpStatus.SERVICE_UNAVAILABLE.value(), "credentialUnavailable", "Credential file unavailable");
        }
    }
}

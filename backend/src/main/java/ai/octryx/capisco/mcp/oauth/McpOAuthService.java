package ai.octryx.capisco.mcp.oauth;

import ai.octryx.capisco.mcp.McpSettings;
import ai.octryx.capisco.security.SlidingWindowRateLimiter;
import ai.octryx.capisco.security.RepositoryUserDetailsService;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import static ai.octryx.capisco.mcp.oauth.McpOAuthRedirects.*;
import static ai.octryx.capisco.mcp.oauth.McpOAuthSecrets.*;

/**
 * OAuth 2.1 for the MCP server (authorization code + PKCE S256, public clients, refresh rotation).
 *
 * <p>Only administrators can consent, and every token use checks again that the user is still an active
 * administrator - a removed role ends access at once, not when the token expires.
 */
@Service
public class McpOAuthService {

    /** Errors in RFC 6749 terms; the controllers turn them into the protocol's error responses. */
    public static class OAuthError extends RuntimeException {
        public final String error;
        public OAuthError(String error, String description) {
            super(description);
            this.error = error;
        }
    }

    public record Consent(String clientName, String redirectHost, String username, String instance) { }
    public record Tokens(String accessToken, String refreshToken, long expiresIn) { }

    public static final String TOO_MANY_REQUESTS = "too_many_requests";
    public static final String REGISTRATION_CLOSED = "registration_closed";

    static final Pattern CHALLENGE = Pattern.compile("[A-Za-z0-9_-]{43,128}");
    static final Pattern VERIFIER = Pattern.compile("[A-Za-z0-9._~-]{43,128}");
    private static final Duration CODE_TTL = Duration.ofMinutes(2);

    private final McpOAuthStore store;
    private final McpSettings settings;
    private final RepositoryUserDetailsService users;

    public McpOAuthService(McpOAuthStore store, McpSettings settings, RepositoryUserDetailsService users) {
        this.store = store;
        this.settings = settings;
        this.users = users;
    }

    // ------------------------------------------------------------- registration (RFC 7591)

    /** Registrations per client IP and hour; registration needs no sign-in, so it is throttled. */
    private SlidingWindowRateLimiter registrations = new SlidingWindowRateLimiter(10, Duration.ofHours(1));
    /** Registered clients at most; abandoned ones (no token after a day) are pruned before refusing. */
    private int maxClients = 500;

    @org.springframework.beans.factory.annotation.Value("${app.mcp.registrations-per-ip-per-hour:10}")
    void setRegistrationsPerIpPerHour(int perHour) {
        this.registrations = new SlidingWindowRateLimiter(perHour, Duration.ofHours(1));
    }

    @org.springframework.beans.factory.annotation.Value("${app.mcp.max-clients:500}")
    void setMaxClients(int maxClients) {
        this.maxClients = maxClients;
    }

    public McpOAuthStore.Client register(String name, List<String> redirectUris) {
        return register(name, redirectUris, null);
    }

    /** Dynamic registration (RFC 7591): throttled per IP and capped; a client still needs an administrator's consent. */
    public McpOAuthStore.Client register(String name, List<String> redirectUris, String clientIp) {
        if (!registrations.tryAcquire(clientIp)) {
            throw new OAuthError(TOO_MANY_REQUESTS, "Too many registrations from this address; try again later.");
        }
        if (redirectUris == null || redirectUris.isEmpty() || redirectUris.size() > 10) {
            throw new OAuthError("invalid_redirect_uri", "Register one to ten redirect URIs.");
        }
        for (String uri : redirectUris) {
            if (uri == null || uri.length() > 500 || !loopback(uri)) {
                throw new OAuthError("invalid_redirect_uri", "Only http://localhost or http://127.0.0.1 redirect URIs are allowed.");
            }
        }
        String clean = name == null || name.isBlank() ? "MCP client" : name.strip();
        clean = clean.length() > 120 ? clean.substring(0, 120) : clean;
        if (store.clientCount() >= maxClients
                && (store.pruneUnusedClients(Instant.now().minus(Duration.ofDays(1))) == 0 || store.clientCount() >= maxClients)) {
            throw new OAuthError(REGISTRATION_CLOSED, "The maximum number of MCP clients is registered; ask an administrator.");
        }
        McpOAuthStore.Client client = new McpOAuthStore.Client("mcp-" + UUID.randomUUID(), clean, List.copyOf(redirectUris));
        store.saveClient(client);
        return client;
    }

    // ------------------------------------------------------------- authorization (public URL, signed-in user)

    private static final Duration REQUEST_TTL = Duration.ofMinutes(10);
    static final List<String> REQUEST_PARAMS = List.of("client_id", "redirect_uri", "response_type", "code_challenge",
            "code_challenge_method", "resource", "state", "scope");

    /**
     * The client's authorization request, checked and parked for ten minutes: the browser goes to the consent page
     * with nothing but the id, which survives any login proxy that mangles long, encoded addresses.
     */
    public String park(Map<String, String> params) {
        validate(params.get("client_id"), params.get("redirect_uri"), params.get("response_type"), params.get("code_challenge"),
                params.get("code_challenge_method"), params.get("resource"));
        Map<String, String> kept = new LinkedHashMap<>();
        for (String k : REQUEST_PARAMS) if (params.get(k) != null) kept.put(k, params.get(k));
        String id = random();
        try {
            store.saveRequest(id, new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(kept), Instant.now().plus(REQUEST_TTL));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        return settings.consentUrl() + "?r=" + id;
    }

    /** The parameters of a parked request; empty when unknown or expired. */
    @SuppressWarnings("unchecked")
    public Optional<Map<String, String>> parked(String id) {
        if (id == null || !id.matches("[A-Za-z0-9_-]{20,64}")) return Optional.empty();
        return store.request(id).map(json -> {
            try {
                return (Map<String, String>) new com.fasterxml.jackson.databind.ObjectMapper().readValue(json, Map.class);
            } catch (Exception e) {
                return null;
            }
        });
    }

    public void unpark(String id) {
        if (id != null) store.dropRequest(id);
    }

    /** Checks client, redirect URI, PKCE and resource - everything that does not depend on who signs in. */
    McpOAuthStore.Client validate(String clientId, String redirectUri, String responseType, String challenge, String method,
                                  String resource) {
        McpOAuthStore.Client client = store.client(clientId == null ? "" : clientId)
                .orElseThrow(() -> new OAuthError("invalid_client", "Unknown client - register it first."));
        // A redirect URI must match exactly, except the port of a loopback address (RFC 8252 7.3).
        if (redirectUri == null || client.redirectUris().stream().noneMatch(r -> sameLoopback(r, redirectUri))) {
            throw new OAuthError("invalid_request", "The redirect URI is not registered for this client.");
        }
        if (!"code".equals(responseType)) throw new OAuthError("unsupported_response_type", "Only response_type=code.");
        if (!"S256".equals(method) || challenge == null || !CHALLENGE.matcher(challenge).matches()) {
            throw new OAuthError("invalid_request", "PKCE with code_challenge_method=S256 is required.");
        }
        if (resource != null && !resource.isBlank() && !settings.resource().equals(resource)) {
            throw new OAuthError("invalid_target", "This server issues tokens only for " + settings.resource() + ".");
        }
        return client;
    }

    /** Checks an authorization request before the consent page shows it; throws when it must not be shown at all. */
    public Consent check(String clientId, String redirectUri, String responseType, String challenge, String method,
                         String resource, String username, boolean admin) {
        McpOAuthStore.Client client = validate(clientId, redirectUri, responseType, challenge, method, resource);
        if (!admin) throw new OAuthError("access_denied", "The Capisco MCP is available to administrators only.");
        return new Consent(client.name(), URI.create(redirectUri).getHost(), username, settings.instanceName());
    }

    /** The user said yes: a one-time code, valid two minutes, bound to client, redirect URI, PKCE challenge and user. */
    public String approve(String clientId, String redirectUri, String challenge, String resource, String state, String username) {
        String code = random();
        store.saveCode(sha256(code), new McpOAuthStore.Code(clientId, username, redirectUri, challenge,
                resource == null || resource.isBlank() ? settings.resource() : resource), Instant.now().plus(CODE_TTL));
        return redirect(redirectUri, Map.of("code", code, "state", state == null ? "" : state, "iss", settings.publicUrl()));
    }

    public String deny(String redirectUri, String state) {
        return redirect(redirectUri, Map.of("error", "access_denied", "state", state == null ? "" : state, "iss", settings.publicUrl()));
    }

    // ------------------------------------------------------------- token endpoint

    public Tokens exchangeCode(String clientId, String code, String redirectUri, String verifier, String resource) {
        if (code == null || verifier == null || !VERIFIER.matcher(verifier).matches()) {
            throw new OAuthError("invalid_request", "code and a PKCE code_verifier are required.");
        }
        McpOAuthStore.Code c = store.takeCode(sha256(code))
                .orElseThrow(() -> new OAuthError("invalid_grant", "The code is unknown, used or expired."));
        if (!c.clientId().equals(clientId) || !c.redirectUri().equals(redirectUri)) {
            throw new OAuthError("invalid_grant", "The code was issued to another client or redirect URI.");
        }
        String expected = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(digest(verifier.getBytes(StandardCharsets.US_ASCII)));
        if (!MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII), c.challenge().getBytes(StandardCharsets.US_ASCII))) {
            throw new OAuthError("invalid_grant", "The code_verifier does not match the code_challenge.");
        }
        if (resource != null && !resource.isBlank() && !resource.equals(c.resource())) {
            throw new OAuthError("invalid_target", "The resource differs from the authorized one.");
        }
        String stamp = requireAdmin(c.username());
        return issue(UUID.randomUUID().toString(), clientId, c.username(), stamp);
    }

    public Tokens refresh(String clientId, String refreshToken) {
        if (refreshToken == null || !refreshToken.startsWith(McpSettings.REFRESH_PREFIX)) {
            throw new OAuthError("invalid_grant", "Unknown refresh token.");
        }
        String sha = sha256(refreshToken);
        McpOAuthStore.Token t = store.token(sha).filter(x -> "refresh".equals(x.kind()))
                .orElseThrow(() -> new OAuthError("invalid_grant", "Unknown refresh token."));
        if (t.revoked()) {
            // A refresh token is used once; seeing it again means a copy exists - end the whole consent.
            store.revokeFamily(t.familyId());
            throw new OAuthError("invalid_grant", "The refresh token was already used; the access was ended. Sign in again.");
        }
        if (!t.clientId().equals(clientId)) throw new OAuthError("invalid_grant", "The refresh token belongs to another client.");
        if (t.expiresAt().isBefore(Instant.now())) throw new OAuthError("invalid_grant", "The refresh token expired. Sign in again.");
        String stamp = requireAdmin(t.username());
        if (!stamp.equals(t.sessionStamp())) {
            // Password set, reset or changed (or account replaced) since the consent: it ends here.
            store.revokeFamily(t.familyId());
            throw new OAuthError("invalid_grant", "The user's credentials changed since this access was granted. Sign in again.");
        }
        store.revokeToken(sha);
        return issue(t.familyId(), clientId, t.username(), stamp);
    }

    public void revoke(String token) {
        if (token == null) return;
        store.token(sha256(token)).ifPresent(t -> store.revokeFamily(t.familyId()));
    }

    private Tokens issue(String familyId, String clientId, String username, String stamp) {
        String access = McpSettings.ACCESS_PREFIX + random();
        String refresh = McpSettings.REFRESH_PREFIX + random();
        store.saveToken(sha256(access), familyId, "access", clientId, username, Instant.now().plusSeconds(settings.accessTtlSeconds()), stamp);
        store.saveToken(sha256(refresh), familyId, "refresh", clientId, username, Instant.now().plus(Duration.ofDays(settings.refreshTtlDays())), stamp);
        return new Tokens(access, refresh, settings.accessTtlSeconds());
    }

    // ------------------------------------------------------------- resource side

    /**
     * The user behind a live access token - only while that user is still an active administrator
     * and the user's credentials are the ones the token was issued under (session stamp).
     */
    public Optional<Authentication> authenticate(String accessToken) {
        if (accessToken == null || !accessToken.startsWith(McpSettings.ACCESS_PREFIX)) return Optional.empty();
        String sha = sha256(accessToken);
        Optional<McpOAuthStore.Token> t = store.token(sha)
                .filter(x -> "access".equals(x.kind()) && !x.revoked() && x.expiresAt().isAfter(Instant.now()));
        if (t.isEmpty()) return Optional.empty();
        UserDetails user;
        try {
            user = users.loadUserByUsername(t.get().username());
        } catch (UsernameNotFoundException gone) {
            return Optional.empty();
        }
        if (!user.isEnabled() || user.getAuthorities().stream().noneMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()))) {
            return Optional.empty();
        }
        if (!currentStamp(t.get().username()).map(s -> s.equals(t.get().sessionStamp())).orElse(false)) {
            return Optional.empty();
        }
        store.touch(sha);
        return Optional.of(new UsernamePasswordAuthenticationToken(
                new org.springframework.security.core.userdetails.User(user.getUsername(), "", user.getAuthorities()),
                null, user.getAuthorities()));
    }

    /** The user's current session stamp; empty when the user is gone, inactive or unreadable. */
    private Optional<String> currentStamp(String username) {
        try {
            return Optional.ofNullable(users.currentSessionStamp(username));
        } catch (RuntimeException e) {
            return Optional.empty();
        }
    }

    /** Active administrator or OAuthError; answers the user's current session stamp. */
    private String requireAdmin(String username) {
        try {
            UserDetails user = users.loadUserByUsername(username);
            Optional<String> stamp = currentStamp(username);
            if (user.isEnabled() && stamp.isPresent()
                    && user.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()))) return stamp.get();
        } catch (UsernameNotFoundException ignored) {
            // falls through
        }
        throw new OAuthError("access_denied", "The Capisco MCP is available to active administrators only.");
    }
}

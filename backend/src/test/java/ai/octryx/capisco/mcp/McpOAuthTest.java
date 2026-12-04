package ai.octryx.capisco.mcp;

import ai.octryx.capisco.mcp.oauth.McpOAuthService;
import ai.octryx.capisco.mcp.oauth.McpOAuthStore;
import ai.octryx.capisco.security.RepositoryUserDetailsService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

/** The MCP sign-in end to end: registration, consent, PKCE, refresh rotation, and the two ports kept apart. */
class McpOAuthTest {

    final Map<String, McpOAuthStore.Client> clients = new HashMap<>();
    final Map<String, Object[]> codes = new HashMap<>();            // sha -> {Code, expires, used}
    final Map<String, McpOAuthStore.Token> tokens = new HashMap<>();
    final Map<String, String> requests = new HashMap<>();
    /** Clients the fake store treats as registered long ago and never used. */
    final Set<String> abandoned = new HashSet<>();
    final Map<String, String> roles = new HashMap<>(Map.of("anna", "ADMIN", "ben", "USER"));
    /** Session stamp per user (id:tokenVersion); a password reset raises the version. */
    final Map<String, String> stamps = new HashMap<>(Map.of("anna", "1:0", "ben", "2:0"));

    final McpOAuthStore store = new McpOAuthStore(null) {
        @Override public void saveClient(Client c) { clients.put(c.clientId(), c); }
        @Override public Optional<Client> client(String id) { return Optional.ofNullable(clients.get(id)); }
        @Override public int clientCount() { return clients.size(); }
        @Override public int pruneUnusedClients(Instant before) {
            int n = clients.size();
            clients.keySet().removeIf(id -> abandoned.contains(id));
            return n - clients.size();
        }
        @Override public void saveRequest(String id, String json, Instant exp) { requests.put(id, json); }
        @Override public Optional<String> request(String id) { return Optional.ofNullable(requests.get(id)); }
        @Override public void dropRequest(String id) { requests.remove(id); }
        @Override public void saveCode(String sha, Code c, Instant exp) { codes.put(sha, new Object[]{c, exp, false}); }
        @Override public Optional<Code> takeCode(String sha) {
            Object[] c = codes.get(sha);
            if (c == null || (boolean) c[2] || ((Instant) c[1]).isBefore(Instant.now())) return Optional.empty();
            c[2] = true;
            return Optional.of((Code) c[0]);
        }
        @Override public void saveToken(String sha, String family, String kind, String client, String user, Instant exp, String stamp) {
            tokens.put(sha, new Token(family, client, user, kind, exp, false, stamp));
        }
        @Override public Optional<Token> token(String sha) { return Optional.ofNullable(tokens.get(sha)); }
        @Override public void touch(String sha) { }
        @Override public void revokeToken(String sha) {
            var t = tokens.get(sha);
            tokens.put(sha, new Token(t.familyId(), t.clientId(), t.username(), t.kind(), t.expiresAt(), true, t.sessionStamp()));
        }
        @Override public void revokeFamily(String family) {
            tokens.replaceAll((k, t) -> t.familyId().equals(family)
                    ? new Token(t.familyId(), t.clientId(), t.username(), t.kind(), t.expiresAt(), true, t.sessionStamp()) : t);
        }
    };

    final RepositoryUserDetailsService users = new RepositoryUserDetailsService() {
        @Override public UserDetails loadUserByUsername(String name) {
            String role = roles.get(name);
            if (role == null) throw new UsernameNotFoundException(name);
            return new User(name, "", List.of(new SimpleGrantedAuthority("ROLE_" + role)));
        }
        @Override public String currentSessionStamp(String name) {
            String stamp = stamps.get(name);
            if (stamp == null) throw new UsernameNotFoundException(name);
            return stamp;
        }
    };

    final McpSettings settings = new McpSettings(true, 8083, "https://mcp.example", "https://capisco.example/capisco", 3600, 30, "test-instance");
    final McpOAuthService oauth = new McpOAuthService(store, settings, users);
    final McpGate gate = new McpGate(settings, oauth);

    static final String VERIFIER = "v".repeat(50);
    static final String CHALLENGE = challenge(VERIFIER);
    static final String REDIRECT = "http://127.0.0.1:53111/callback";

    static String challenge(String verifier) {
        try {
            return Base64.getUrlEncoder().withoutPadding().encodeToString(
                    MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    static Map<String, String> query(String url) {
        Map<String, String> out = new HashMap<>();
        for (String kv : URI.create(url).getRawQuery().split("&")) {
            String[] p = kv.split("=", 2);
            out.put(p[0], URLDecoder.decode(p[1], StandardCharsets.UTF_8));
        }
        return out;
    }

    String clientId() {
        return oauth.register("Claude Code", List.of("http://127.0.0.1:0/callback")).clientId();
    }

    McpOAuthService.Tokens signIn(String user) {
        String client = clientId();
        oauth.check(client, REDIRECT, "code", CHALLENGE, "S256", settings.resource(), user, "ADMIN".equals(roles.get(user)));
        Map<String, String> back = query(oauth.approve(client, REDIRECT, CHALLENGE, settings.resource(), "st-1", user));
        assertEquals("st-1", back.get("state"));
        assertEquals("https://mcp.example", back.get("iss"));
        return oauth.exchangeCode(client, back.get("code"), REDIRECT, VERIFIER, settings.resource());
    }

    MockHttpServletResponse call(int port, String method, String path, Map<String, String> headers, AtomicReference<Authentication> seen)
            throws Exception {
        var request = new MockHttpServletRequest(method, "/capisco" + path);
        request.setContextPath("/capisco");
        request.setLocalPort(port);
        headers.forEach(request::addHeader);
        var response = new MockHttpServletResponse();
        gate.doFilter(request, response, new MockFilterChain() {
            @Override public void doFilter(jakarta.servlet.ServletRequest q, jakarta.servlet.ServletResponse s) {
                seen.set(SecurityContextHolder.getContext().getAuthentication());
            }
        });
        return response;
    }

    @AfterEach
    void clear() { SecurityContextHolder.clearContext(); }

    @Test
    @DisplayName("An administrator signs in with PKCE and reaches the MCP endpoint as themselves")
    void adminSignsInAndCallsMcp() throws Exception {
        var t = signIn("anna");
        var seen = new AtomicReference<Authentication>();
        var r = call(8083, "POST", "/api/mcp", Map.of("Authorization", "Bearer " + t.accessToken()), seen);
        assertEquals(200, r.getStatus());
        assertEquals("anna", seen.get().getName());
        assertTrue(seen.get().getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN")));
    }

    @Test
    @DisplayName("Without a token the MCP endpoint points the client to the sign-in metadata")
    void missingTokenNamesResourceMetadata() throws Exception {
        var r = call(8083, "POST", "/api/mcp", Map.of(), new AtomicReference<>());
        assertEquals(401, r.getStatus());
        assertEquals("Bearer resource_metadata=\"https://mcp.example/.well-known/oauth-protected-resource\"", r.getHeader("WWW-Authenticate"));
    }

    @Test
    @DisplayName("The ports stay apart: sign-in proxy headers refused on the MCP port, MCP tokens and paths absent on the main port")
    void portsStayApart() throws Exception {
        var t = signIn("anna");
        assertEquals(400, call(8083, "POST", "/api/mcp", Map.of("X-Remote-User", "anna", "Authorization", "Bearer " + t.accessToken()),
                new AtomicReference<>()).getStatus());
        assertEquals(404, call(8083, "GET", "/api/users", Map.of(), new AtomicReference<>()).getStatus());
        assertEquals(401, call(8081, "GET", "/api/users", Map.of("Authorization", "Bearer " + t.accessToken()), new AtomicReference<>()).getStatus());
        assertEquals(404, call(8081, "POST", "/api/mcp", Map.of(), new AtomicReference<>()).getStatus());
        assertEquals(404, call(8081, "POST", "/oauth/token", Map.of(), new AtomicReference<>()).getStatus());
        assertEquals(200, call(8083, "GET", "/.well-known/oauth-protected-resource", Map.of(), new AtomicReference<>()).getStatus());
        assertEquals(405, call(8083, "GET", "/api/mcp", Map.of(), new AtomicReference<>()).getStatus());
    }

    @Test
    @DisplayName("The authorization request is parked on the MCP host; the consent page gets only a short id")
    void requestIsParked() throws Exception {
        String client = clientId();
        String url = oauth.park(Map.of("client_id", client, "redirect_uri", REDIRECT, "response_type", "code",
                "code_challenge", CHALLENGE, "code_challenge_method", "S256", "state", "st-9"));
        assertTrue(url.startsWith("https://capisco.example/capisco/mcp/authorize?r="), url);
        String id = url.substring(url.indexOf("r=") + 2);
        assertTrue(id.matches("[A-Za-z0-9_-]{20,64}"), "a short, unencoded id survives login proxies");
        var parked = oauth.parked(id).orElseThrow();
        assertEquals(REDIRECT, parked.get("redirect_uri"));
        assertEquals("st-9", parked.get("state"));
        oauth.unpark(id);
        assertTrue(oauth.parked(id).isEmpty());
        assertThrows(McpOAuthService.OAuthError.class, () -> oauth.park(Map.of("client_id", client,
                "redirect_uri", "http://127.0.0.1:1/elsewhere", "response_type", "code", "code_challenge", CHALLENGE,
                "code_challenge_method", "S256")), "an unregistered redirect is refused before anything is parked");
        assertEquals(200, call(8083, "GET", "/oauth/authorize", Map.of(), new AtomicReference<>()).getStatus(), "admitted on the MCP port");
        assertEquals(404, call(8081, "GET", "/oauth/authorize", Map.of(), new AtomicReference<>()).getStatus(), "absent on the main port");
    }

    @Test
    @DisplayName("A code works once and only with the right PKCE verifier")
    void codeIsSingleUseAndBoundToPkce() {
        String client = clientId();
        Map<String, String> back = query(oauth.approve(client, REDIRECT, CHALLENGE, null, "s", "anna"));
        var wrong = assertThrows(McpOAuthService.OAuthError.class,
                () -> oauth.exchangeCode(client, back.get("code"), REDIRECT, "w".repeat(50), null));
        assertEquals("invalid_grant", wrong.error);
        // the failed attempt consumed the code: a stolen code cannot be retried with guesses
        assertThrows(McpOAuthService.OAuthError.class, () -> oauth.exchangeCode(client, back.get("code"), REDIRECT, VERIFIER, null));
    }

    @Test
    @DisplayName("Only administrators can consent, and a removed role ends a live token at once")
    void adminsOnly() throws Exception {
        String client = clientId();
        var denied = assertThrows(McpOAuthService.OAuthError.class,
                () -> oauth.check(client, REDIRECT, "code", CHALLENGE, "S256", null, "ben", false));
        assertEquals("access_denied", denied.error);
        var t = signIn("anna");
        roles.put("anna", "USER");
        assertEquals(401, call(8083, "POST", "/api/mcp", Map.of("Authorization", "Bearer " + t.accessToken()), new AtomicReference<>()).getStatus());
    }

    @Test
    @DisplayName("Refresh rotates; reusing an old refresh token ends the whole consent")
    void refreshRotation() throws Exception {
        String client = clientId();
        Map<String, String> back = query(oauth.approve(client, REDIRECT, CHALLENGE, null, "s", "anna"));
        var first = oauth.exchangeCode(client, back.get("code"), REDIRECT, VERIFIER, null);
        var second = oauth.refresh(client, first.refreshToken());
        assertNotEquals(first.accessToken(), second.accessToken());
        var replay = assertThrows(McpOAuthService.OAuthError.class, () -> oauth.refresh(client, first.refreshToken()));
        assertEquals("invalid_grant", replay.error);
        assertEquals(401, call(8083, "POST", "/api/mcp", Map.of("Authorization", "Bearer " + second.accessToken()), new AtomicReference<>()).getStatus(),
                "the replay revoked the newer tokens of the same consent too");
    }

    @Test
    @DisplayName("A password reset ends live MCP access and refresh tokens at once")
    void passwordResetEndsMcpTokens() throws Exception {
        String client = clientId();
        Map<String, String> back = query(oauth.approve(client, REDIRECT, CHALLENGE, null, "s", "anna"));
        var t = oauth.exchangeCode(client, back.get("code"), REDIRECT, VERIFIER, null);
        assertEquals(200, call(8083, "POST", "/api/mcp", Map.of("Authorization", "Bearer " + t.accessToken()), new AtomicReference<>()).getStatus());
        stamps.put("anna", "1:1");
        assertEquals(401, call(8083, "POST", "/api/mcp", Map.of("Authorization", "Bearer " + t.accessToken()), new AtomicReference<>()).getStatus(),
                "the access token was issued under the old password");
        var refused = assertThrows(McpOAuthService.OAuthError.class, () -> oauth.refresh(client, t.refreshToken()));
        assertEquals("invalid_grant", refused.error);
        assertTrue(tokens.values().stream().filter(x -> x.username().equals("anna")).allMatch(McpOAuthStore.Token::revoked),
                "the whole consent is revoked");
    }

    @Test
    @DisplayName("A token stored without a session stamp (issued before stamps existed) is refused")
    void tokenWithoutStampIsRefused() throws Exception {
        var t = signIn("anna");
        tokens.replaceAll((k, x) -> new McpOAuthStore.Token(x.familyId(), x.clientId(), x.username(), x.kind(), x.expiresAt(), x.revoked(), null));
        assertEquals(401, call(8083, "POST", "/api/mcp", Map.of("Authorization", "Bearer " + t.accessToken()), new AtomicReference<>()).getStatus());
    }

    @Test
    @DisplayName("Unauthenticated registration is throttled per address and capped in total")
    void registrationLimits() {
        List<String> uris = List.of("http://127.0.0.1:0/callback");
        for (int i = 0; i < 10; i++) {
            oauth.register("flood", uris, "203.0.113.1");
        }
        McpOAuthService.OAuthError limited = assertThrows(McpOAuthService.OAuthError.class,
                () -> oauth.register("flood", uris, "203.0.113.1"));
        assertEquals(McpOAuthService.TOO_MANY_REQUESTS, limited.error);
        assertEquals(10, clients.size(), "a refused registration stores nothing");

        org.springframework.test.util.ReflectionTestUtils.invokeMethod(oauth, "setMaxClients", 12);
        oauth.register("a", uris, "198.51.100.1");
        oauth.register("b", uris, "198.51.100.2");
        McpOAuthService.OAuthError full = assertThrows(McpOAuthService.OAuthError.class,
                () -> oauth.register("c", uris, "198.51.100.3"));
        assertEquals(McpOAuthService.REGISTRATION_CLOSED, full.error);
        // Abandoned registrations make room again.
        abandoned.addAll(clients.keySet().stream().limit(3).toList());
        assertDoesNotThrow(() -> oauth.register("c", uris, "198.51.100.3"));
    }

    @Test
    @DisplayName("Registration and requests accept loopback redirects only, matched exactly except the port")
    void loopbackOnly() {
        assertThrows(McpOAuthService.OAuthError.class, () -> oauth.register("x", List.of("https://evil.example/cb")));
        assertThrows(McpOAuthService.OAuthError.class, () -> oauth.register("x", List.of()));
        String client = clientId();
        assertDoesNotThrow(() -> oauth.check(client, "http://127.0.0.1:61000/callback", "code", CHALLENGE, "S256", null, "anna", true));
        assertThrows(McpOAuthService.OAuthError.class,
                () -> oauth.check(client, "http://127.0.0.1:61000/other", "code", CHALLENGE, "S256", null, "anna", true));
        assertThrows(McpOAuthService.OAuthError.class,
                () -> oauth.check(client, REDIRECT, "code", CHALLENGE, "plain", null, "anna", true));
        assertThrows(McpOAuthService.OAuthError.class,
                () -> oauth.check(client, REDIRECT, "code", CHALLENGE, "S256", "https://other/api/mcp", "anna", true));
    }
}

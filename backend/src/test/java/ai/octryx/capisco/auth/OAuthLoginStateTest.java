package ai.octryx.capisco.auth;

import ai.octryx.capisco.auth.data.OAuthProvider;
import ai.octryx.capisco.auth.service.OAuthProviderService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.util.UriComponentsBuilder;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** The OAuth state is chosen by the server, bound to the browser by a signed HttpOnly cookie, and checked on return. */
class OAuthLoginStateTest {

    /** A throwaway key built at run time (64 bytes, Base64), as JWT_SECRET would be. */
    private static final String SECRET = java.util.Base64.getEncoder().encodeToString("test-only ".repeat(7).getBytes());

    @Test
    @DisplayName("Only the state issued with the cookie verifies; tampered, foreign or expired cookies do not")
    void verify() {
        OAuthLoginState states = new OAuthLoginState(SECRET);
        OAuthLoginState.Started started = states.start(3L, "https://app.example.com/oauth2/authorize");
        var pending = states.verify(started.state(), started.cookieValue()).orElseThrow();
        assertEquals(3L, pending.providerId());
        assertEquals("https://app.example.com/oauth2/authorize", pending.redirectUri());
        assertEquals(started.codeChallenge(), OAuthLoginState.challenge(pending.codeVerifier()));
        // The nonce sent to the provider travels signed in the cookie; the ID token must carry exactly it.
        assertEquals(started.nonce(), pending.nonce());
        assertNotEquals(started.nonce(), states.start(3L, null).nonce());

        assertTrue(states.verify("other-state", started.cookieValue()).isEmpty());
        assertTrue(states.verify(started.state(), null).isEmpty());
        assertTrue(states.verify(null, started.cookieValue()).isEmpty());
        String cookie = started.cookieValue();
        String tampered = (cookie.charAt(0) == 'A' ? 'B' : 'A') + cookie.substring(1);
        assertTrue(states.verify(started.state(), tampered).isEmpty());
        // a cookie of another installation (other secret)
        assertTrue(new OAuthLoginState(SECRET + "x").verify(started.state(), cookie).isEmpty());

        Clock later = Clock.fixed(Instant.now().plus(OAuthLoginState.TTL).plus(Duration.ofSeconds(5)), ZoneOffset.UTC);
        OAuthLoginState expired = new OAuthLoginState(SECRET, later);
        assertTrue(expired.verify(started.state(), cookie).isEmpty());
    }

    private static OAuthCallbackController controller(OAuthLoginState states, OAuthProvider provider) {
        OAuthProviderService providers = new OAuthProviderService(null) {
            @Override
            public Optional<OAuthProvider> findById(Long id) {
                return provider != null && provider.getId().equals(id) ? Optional.of(provider) : Optional.empty();
            }
        };
        OAuthCallbackController c = new OAuthCallbackController(providers);
        ReflectionTestUtils.setField(c, "loginState", states);
        ReflectionTestUtils.setField(c, "authSettings", new ai.octryx.capisco.auth.service.AuthSettingsService(null) {
            @Override public boolean oauthEnabled() { return true; }
        });
        return c;
    }

    private static OAuthProvider provider() {
        OAuthProvider p = new OAuthProvider();
        ReflectionTestUtils.setField(p, "id", 3L);
        p.setName("Example IdP");
        p.setEnabled(true);
        p.setClientId("client-a");
        p.setAuthorizationUri("https://idp.example.com/authorize");
        p.setRedirectUri("{baseUrl}/oauth2/authorize");
        p.setScopes(new java.util.HashSet<>(Set.of("openid", "profile")));
        return p;
    }

    @Test
    @DisplayName("Start: server-side state with PKCE S256 and an HttpOnly state cookie")
    void startIssuesStateAndPkce() {
        OAuthLoginState states = new OAuthLoginState(SECRET);
        ResponseEntity<?> answer = controller(states, provider()).startOAuthLogin(3L,
                Map.of("baseUrl", "https://app.example.com/some/path"), new MockHttpServletRequest());
        assertEquals(200, answer.getStatusCode().value());
        String url = (String) ((Map<?, ?>) answer.getBody()).get("authorizationUrl");
        var params = UriComponentsBuilder.fromUriString(url).build().getQueryParams();
        assertEquals("S256", params.getFirst("code_challenge_method"));
        assertNotNull(params.getFirst("code_challenge"));
        assertEquals("code", params.getFirst("response_type"));
        String state = params.getFirst("state");
        assertNotNull(state);

        String setCookie = answer.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
        assertTrue(setCookie.startsWith(OAuthLoginState.COOKIE + "="));
        assertTrue(setCookie.contains("HttpOnly"));
        assertTrue(setCookie.contains("SameSite=Lax"));
        String cookie = setCookie.substring(OAuthLoginState.COOKIE.length() + 1, setCookie.indexOf(';'));
        var pending = states.verify(state, cookie).orElseThrow();
        assertEquals("https://app.example.com/oauth2/authorize", pending.redirectUri());
        assertEquals(pending.nonce(), params.getFirst("nonce"), "the nonce the ID token must carry is sent");
        assertTrue(params.getFirst("scope").contains("openid"));

        assertEquals(400, controller(states, provider()).startOAuthLogin(3L, Map.of("baseUrl", "javascript:alert(1)"),
                new MockHttpServletRequest()).getStatusCode().value());
        assertEquals(404, controller(states, provider()).startOAuthLogin(4L, Map.of(), new MockHttpServletRequest())
                .getStatusCode().value());
    }

    @Test
    @DisplayName("Callback: a state the client composed (old Base64 provider state) or a missing cookie is refused")
    void callbackRequiresIssuedState() {
        OAuthLoginState states = new OAuthLoginState(SECRET);
        OAuthCallbackController c = controller(states, provider());
        String forged = java.util.Base64.getEncoder().encodeToString("{\"provider\":3}".getBytes());
        assertEquals(400, c.handleStandardOAuthCallback("code-1", forged, null, null, new MockHttpServletRequest())
                .getStatusCode().value());
        OAuthLoginState.Started started = states.start(3L, "https://app.example.com/oauth2/authorize");
        assertEquals(400, c.handleStandardOAuthCallback("code-2", started.state(), null, null, new MockHttpServletRequest())
                .getStatusCode().value());
        assertEquals(400, c.handleStandardOAuthCallback("code-3", forged, null, started.cookieValue(),
                new MockHttpServletRequest()).getStatusCode().value());
    }
}

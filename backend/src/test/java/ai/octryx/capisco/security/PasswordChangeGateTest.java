package ai.octryx.capisco.security;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Base64;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A token issued while a password change is required opens nothing but the
 * password-change screen's own calls. JWT filter and gate run together, as in
 * the security chain.
 */
class PasswordChangeGateTest {

    private static final String BASE = "/capisco";
    private static final String STAMP = "1:0";
    /** The admin's current session stamp, as the user table would answer it. */
    private static final RepositoryUserDetailsService CURRENT = new RepositoryUserDetailsService() {
        @Override public String currentSessionStamp(String username) { return STAMP; }
    };
    private JwtTokenProvider provider;

    /** Stands in for the application: reaching it answers 200. */
    private static final class ReachedServlet extends jakarta.servlet.http.HttpServlet {
        @Override
        protected void service(jakarta.servlet.http.HttpServletRequest rq, jakarta.servlet.http.HttpServletResponse rs) {
            rs.setStatus(200);
        }
    }

    @BeforeEach
    void setUp() {
        provider = new JwtTokenProvider();
        byte[] secret = new byte[64];
        for (int i = 0; i < secret.length; i++) {
            secret[i] = (byte) (i + 7);
        }
        ReflectionTestUtils.setField(provider, "jwtSecretString", Base64.getEncoder().encodeToString(secret));
        ReflectionTestUtils.setField(provider, "jwtExpirationMs", 60_000);
        ReflectionTestUtils.invokeMethod(provider, "init");
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    private Authentication admin() {
        var principal = new org.springframework.security.core.userdetails.User(
                "admin", "n/a", List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        return new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
    }

    /** Runs JWT filter then gate; returns the status, 200 when the request got through. */
    private MockHttpServletResponse call(String method, String path, String token) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(method, BASE + path);
        request.setContextPath(BASE);
        if (token != null) {
            request.addHeader("Authorization", "Bearer " + token);
        }
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain(new ReachedServlet(),
                new JwtAuthenticationFilter(provider, CURRENT), new PasswordChangeGate());
        try {
            chain.doFilter(request, response);
        } finally {
            SecurityContextHolder.clearContext();
        }
        return response;
    }

    @Test
    @DisplayName("The claim is only in tokens issued while the change is required")
    void claim() {
        assertTrue(provider.isPasswordChangeRequired(provider.generateToken(admin(), null, true)));
        assertFalse(provider.isPasswordChangeRequired(provider.generateToken(admin(), null, false)));
        assertFalse(provider.isPasswordChangeRequired(provider.generateToken(admin(), "t1")));
    }

    @Test
    @DisplayName("While the change is required the API answers 403 PASSWORD_CHANGE_REQUIRED")
    void blocked() throws Exception {
        String token = provider.generateToken(admin(), null, true, STAMP);
        for (String[] c : new String[][]{
                {"GET", "/api/applications"}, {"GET", "/api/users"}, {"POST", "/api/auth/register"},
                {"GET", "/api/auth/settings"}, {"PUT", "/api/translations/en/core/x"}, {"GET", "/actuator/info"}}) {
            MockHttpServletResponse response = call(c[0], c[1], token);
            assertEquals(403, response.getStatus(), c[0] + " " + c[1]);
            assertTrue(response.getContentAsString().contains("\"code\":\"PASSWORD_CHANGE_REQUIRED\""), c[1]);
        }
    }

    @Test
    @DisplayName("The password-change screen's own calls stay open")
    void open() throws Exception {
        String token = provider.generateToken(admin(), null, true, STAMP);
        for (String[] c : new String[][]{
                {"POST", "/api/auth/change-password"}, {"GET", "/api/auth/me"}, {"GET", "/api/translations/en"},
                {"GET", "/api/auth/public/login-options"}, {"GET", "/actuator/health"}, {"GET", "/"},
                {"GET", "/assets/index.js"}}) {
            assertEquals(200, call(c[0], c[1], token).getStatus(), c[0] + " " + c[1]);
        }
    }

    @Test
    @DisplayName("A token without the claim is not restricted")
    void unrestricted() throws Exception {
        assertEquals(200, call("GET", "/api/applications", provider.generateToken(admin(), null, false, STAMP)).getStatus());
    }

    @Test
    @DisplayName("A session from an earlier filter (sign-in proxy headers) is not affected")
    void trustedHeaderSessionPasses() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", BASE + "/api/applications");
        request.setContextPath(BASE);
        request.addHeader("Authorization", "Bearer " + provider.generateToken(admin(), null, true, STAMP));
        SecurityContextHolder.getContext().setAuthentication(admin());
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain(new ReachedServlet(),
                new JwtAuthenticationFilter(provider, CURRENT), new PasswordChangeGate());
        chain.doFilter(request, response);
        assertEquals(200, response.getStatus());
        assertNull(request.getAttribute(PasswordChangeGate.REQUIRED));
        assertNotNull(chain.getRequest());
    }
}

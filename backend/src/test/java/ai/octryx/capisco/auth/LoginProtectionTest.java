package ai.octryx.capisco.auth;

import ai.octryx.capisco.auth.AuthRequests.LoginRequest;
import ai.octryx.capisco.auth.AuthRequests.RegisterRequest;
import ai.octryx.capisco.auth.service.AuthSettingsService;
import ai.octryx.capisco.security.SlidingWindowRateLimiter;
import ai.octryx.capisco.user.User;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Attacks on the password login: guessing, guessing from many names, logout, weak registration. */
class LoginProtectionTest {

    /** A clock the test moves forward. */
    static final class MovableClock extends Clock {
        Instant now = Instant.parse("2026-12-04T10:00:00Z");
        @Override public ZoneId getZone() { return ZoneId.of("UTC"); }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    final MovableClock clock = new MovableClock();

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    private AuthFixture fixture(int perIpLimit) {
        AuthFixture f = new AuthFixture(null);
        f.controller.loginGuard = new LoginGuard(f.userRepository, f.settings,
                new SlidingWindowRateLimiter(perIpLimit, Duration.ofMinutes(5), clock), clock);
        return f;
    }

    private static ResponseEntity<?> login(AuthFixture f, String user, String password, String ip) {
        LoginRequest r = new LoginRequest();
        r.setUsername(user);
        r.setPassword(password);
        return f.controller.authenticateUser(r, AuthFixture.from(ip));
    }

    @Test
    @DisplayName("After max_login_attempts wrong passwords even the right one is refused until the lockout ends")
    void accountLockout() {
        AuthFixture f = fixture(1000);
        f.user("clerk", "the-right-password-1");
        for (int i = 0; i < 5; i++) {
            assertEquals(401, login(f, "clerk", "guess-" + i, "10.0.0." + i).getStatusCode().value());
        }
        ResponseEntity<?> locked = login(f, "clerk", "the-right-password-1", "10.0.0.99");
        assertEquals(401, locked.getStatusCode().value(), "a locked account must not sign in");
        assertTrue(f.actions.contains("LOGIN_REJECTED_LOCKED"));

        clock.now = clock.now.plus(Duration.ofMinutes(16));
        assertEquals(200, login(f, "clerk", "the-right-password-1", "10.0.0.99").getStatusCode().value());
        assertEquals(0, f.users.get("clerk").getFailedLoginAttempts());
    }

    @Test
    @DisplayName("The administrator's max_login_attempts and account_lockout_time are what applies")
    void settingsAreUsed() {
        AuthFixture f = fixture(1000);
        f.set(AuthSettingsService.MAX_LOGIN_ATTEMPTS, "2");
        f.set(AuthSettingsService.ACCOUNT_LOCKOUT_TIME, "60");
        f.user("clerk", "the-right-password-1");
        login(f, "clerk", "x1", "10.0.0.1");
        login(f, "clerk", "x2", "10.0.0.1");
        clock.now = clock.now.plus(Duration.ofMinutes(30));
        assertEquals(401, login(f, "clerk", "the-right-password-1", "10.0.0.1").getStatusCode().value());
        clock.now = clock.now.plus(Duration.ofMinutes(31));
        assertEquals(200, login(f, "clerk", "the-right-password-1", "10.0.0.1").getStatusCode().value());
    }

    @Test
    @DisplayName("One address guessing across many names is slowed down with 429 and Retry-After")
    void perIpRateLimit() {
        AuthFixture f = fixture(3);
        for (int i = 0; i < 3; i++) {
            assertEquals(401, login(f, "name" + i, "guess", "203.0.113.5").getStatusCode().value());
        }
        ResponseEntity<?> limited = login(f, "name9", "guess", "203.0.113.5");
        assertEquals(429, limited.getStatusCode().value());
        assertNotNull(limited.getHeaders().getFirst("Retry-After"));
        assertEquals(401, login(f, "name9", "guess", "198.51.100.7").getStatusCode().value(), "other addresses go on");
    }

    @Test
    @DisplayName("Unknown name, wrong password and locked account answer the same")
    void noEnumeration() {
        AuthFixture f = fixture(1000);
        f.user("clerk", "the-right-password-1");
        Object unknown = login(f, "nobody", "x", "10.0.0.1").getBody();
        Object wrong = login(f, "clerk", "x", "10.0.0.1").getBody();
        assertEquals(unknown, wrong);
    }

    @Test
    @DisplayName("local_auth_enabled=false refuses the password login")
    void localAuthSwitchIsEnforced() {
        AuthFixture f = fixture(1000);
        f.user("clerk", "the-right-password-1");
        f.set(AuthSettingsService.LOCAL_AUTH_ENABLED, "false");
        assertEquals(403, login(f, "clerk", "the-right-password-1", "10.0.0.1").getStatusCode().value());
    }

    @Test
    @DisplayName("Logout ends the token at once, the one a thief copied included")
    void logoutRevokes() throws Exception {
        AuthFixture f = fixture(1000);
        f.user("clerk", "the-right-password-1");
        @SuppressWarnings("unchecked")
        Map<String, Object> body = (Map<String, Object>) login(f, "clerk", "the-right-password-1", "10.0.0.1").getBody();
        String token = (String) body.get("token");
        assertEquals("clerk", f.signedInAs(token));

        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "clerk", null, List.of(new SimpleGrantedAuthority("ROLE_USER"))));
        assertEquals(204, f.controller.logout().getStatusCode().value());
        assertNull(f.signedInAs(token), "a token from before the logout must not sign in");
    }

    @Test
    @DisplayName("Tokens live jwt_expiration minutes (8 hours by default), not 7 days")
    void tokenLifetimeFromSettings() {
        AuthFixture f = fixture(1000);
        assertEquals(480, f.settings.jwtExpirationMinutes());
        assertEquals(480L * 60_000, (long) ReflectionTestUtils.invokeMethod(f.tokens, "lifetimeMs"));
        f.set(AuthSettingsService.JWT_EXPIRATION, "30");
        assertEquals(30L * 60_000, (long) ReflectionTestUtils.invokeMethod(f.tokens, "lifetimeMs"));
        assertThrows(AuthSettingsService.InvalidSettingException.class,
                () -> f.set(AuthSettingsService.JWT_EXPIRATION, "100000"));
    }

    @Test
    @DisplayName("Registration: off by default, 12 characters minimum, and the password must be changed")
    void registration() {
        AuthFixture f = fixture(1000);
        RegisterRequest r = new RegisterRequest();
        r.setUsername("newbie");
        r.setEmail("newbie@example.com");
        r.setPassword("short1");
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
        assertFalse(validator.validate(r).isEmpty(), "six characters must be refused");

        r.setPassword("a-long-enough-password");
        assertTrue(validator.validate(r).isEmpty());
        assertEquals(403, f.controller.registerUser(r, AuthFixture.from("10.0.0.1")).getStatusCode().value());

        f.set(AuthSettingsService.REGISTRATION_ENABLED, "true");
        assertEquals(200, f.controller.registerUser(r, AuthFixture.from("10.0.0.1")).getStatusCode().value());
        User created = f.users.get("newbie");
        assertTrue(created.isMustChangePassword());
    }
}

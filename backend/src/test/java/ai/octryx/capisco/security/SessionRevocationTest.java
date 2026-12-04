package ai.octryx.capisco.security;

import ai.octryx.capisco.user.OwnPasswordService;
import ai.octryx.capisco.user.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Password changes, deactivation, deletion and role or group changes end earlier tokens at once via the session stamp.
 * Fail closed: no stamp, no user or an inactive user means no authentication.
 */
class SessionRevocationTest extends SessionFixture {

    @Test
    @DisplayName("A current token signs in")
    void currentTokenWorks() throws Exception {
        user("clerk", "own-password-123");
        assertEquals("clerk", signedInAs(token("clerk")));
    }

    @Test
    @DisplayName("A token in the URL (?token=) signs nobody in - only the Authorization header counts")
    void tokenInQueryIsIgnored() throws Exception {
        user("clerk", "own-password-123");
        String token = token("clerk");
        SecurityContextHolder.clearContext();
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/applications");
        request.addParameter("token", token);
        AtomicReference<String> seen = new AtomicReference<>();
        MockFilterChain chain = new MockFilterChain(new jakarta.servlet.http.HttpServlet() {
            @Override
            protected void service(jakarta.servlet.http.HttpServletRequest rq, jakarta.servlet.http.HttpServletResponse rs) {
                Authentication a = SecurityContextHolder.getContext().getAuthentication();
                seen.set(a == null ? null : a.getName());
            }
        }, filter);
        chain.doFilter(request, new MockHttpServletResponse());
        SecurityContextHolder.clearContext();
        assertNull(seen.get());
    }

    @Test
    @DisplayName("An administrator's password reset ends the tokens issued before")
    void adminResetEndsEarlierTokens() throws Exception {
        User clerk = user("clerk", "own-password-123");
        String before = token("clerk");
        userService().resetPassword(clerk.getId(), "reset-by-admin");
        assertNull(signedInAs(before), "a token from before the reset must not sign in");
        assertEquals("clerk", signedInAs(token("clerk")), "a token issued after the reset works");
    }

    @Test
    @DisplayName("Changing the own password ends every other session; the new token works")
    void ownChangeEndsOtherSessions() throws Exception {
        user("clerk", "own-password-123");
        String otherBrowser = token("clerk");
        new OwnPasswordService(users(), encoder, "admin").change("clerk", "own-password-123", "a-much-better-secret");
        assertNull(signedInAs(otherBrowser));
        assertEquals("clerk", signedInAs(token("clerk")));
    }

    @Test
    @DisplayName("A refused password change does not end the session")
    void refusedChangeKeepsTheSession() throws Exception {
        user("clerk", "own-password-123");
        String current = token("clerk");
        assertThrows(OwnPasswordService.RefusedException.class,
                () -> new OwnPasswordService(users(), encoder, "admin").change("clerk", "wrong", "a-much-better-secret"));
        assertEquals("clerk", signedInAs(current));
    }

    @Test
    @DisplayName("Deactivating the account ends its tokens, also after reactivation")
    void deactivationEndsTokens() throws Exception {
        User clerk = user("clerk", "own-password-123");
        user("root", "root-password-123");
        String before = token("clerk");
        actAs("root");
        userService().toggleUserStatus(clerk.getId(), false);
        assertNull(signedInAs(before), "inactive");
        actAs("root");
        userService().toggleUserStatus(clerk.getId(), true);
        assertNull(signedInAs(before), "reactivating does not revive the old token");
    }

    @Test
    @DisplayName("A token of a deleted user does not sign in a later user of the same name")
    void deletedUserTokenDoesNotFitANewUser() throws Exception {
        user("clerk", "own-password-123");
        String old = token("clerk");
        stored.remove("clerk");
        assertNull(signedInAs(old), "user gone");
        user("clerk", "new-person-password");
        assertNull(signedInAs(old), "same name, other user");
    }

    @Test
    @DisplayName("A token without the session claim is refused (fail closed)")
    void tokenWithoutStampIsRefused() throws Exception {
        user("clerk", "own-password-123");
        assertNull(signedInAs(provider.generateToken(auth("clerk"), null, false)));
        assertNull(provider.getSessionStampFromJWT(provider.generateToken(auth("clerk"))));
    }

    @Test
    @DisplayName("Without a user lookup the filter authenticates nobody")
    void noLookupNoSession() throws Exception {
        user("clerk", "own-password-123");
        filter = new JwtAuthenticationFilter(provider, null);
        assertNull(signedInAs(token("clerk")));
    }

    @Test
    @DisplayName("The OAuth path carries the stamp too")
    void oauthTokenCarriesTheStamp() throws Exception {
        User clerk = user("clerk", "own-password-123");
        String oauth = provider.generateTokenForUser(clerk);
        assertEquals(clerk.sessionStamp(), provider.getSessionStampFromJWT(oauth));
        assertEquals("clerk", signedInAs(oauth));
        clerk.revokeSessions();
        assertNull(signedInAs(oauth));
    }
}

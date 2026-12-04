package ai.octryx.capisco.security;

import ai.octryx.capisco.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Base64;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Tests for issuing the tenant claim in the JwtTokenProvider. Without Mockito by
 * project convention: the real provider is initialised with a test secret
 * through ReflectionTestUtils.
 */
class JwtTokenProviderTest {

    private JwtTokenProvider provider;

    @BeforeEach
    void setUp() {
        provider = new JwtTokenProvider();
        // 64 byte secret (Base64) for HS512, as configured in production
        byte[] secret = new byte[64];
        for (int i = 0; i < secret.length; i++) {
            secret[i] = (byte) i;
        }
        ReflectionTestUtils.setField(provider, "jwtSecretString", Base64.getEncoder().encodeToString(secret));
        ReflectionTestUtils.setField(provider, "jwtExpirationMs", 60_000);
        ReflectionTestUtils.invokeMethod(provider, "init");
    }

    /**
     * The token carries the tenant MARKER, not the tenant assignment - the
     * claim labels what the user does, it does not grant sight of data.
     */
    private User userWithMarker(String tenantMarker) {
        User user = new User("alice", "alice@example.com", "irrelevant-hash");
        user.setId(42L);
        user.setRoles(Set.of("USER"));
        user.setTenantMarker(tenantMarker);
        return user;
    }

    private Authentication authenticationFor(String username) {
        org.springframework.security.core.userdetails.User principal =
                new org.springframework.security.core.userdetails.User(
                        username, "n/a", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        return new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
    }

    @Test
    @DisplayName("generateTokenForUser: a tenant marker that is set lands as the 'tenant' claim in the token")
    void tokenForUserCarriesTenantClaim() {
        String token = provider.generateTokenForUser(userWithMarker("acme"));
        assertEquals("acme", provider.getTenantFromJWT(token));
    }

    @Test
    @DisplayName("generateTokenForUser: the tenant marker is trimmed")
    void tokenForUserTrimsTenantClaim() {
        String token = provider.generateTokenForUser(userWithMarker("  acme  "));
        assertEquals("acme", provider.getTenantFromJWT(token));
    }

    @Test
    @DisplayName("generateTokenForUser: without a tenant marker (existing user) there is no claim, so null")
    void tokenForUserWithoutTenantHasNoClaim() {
        String token = provider.generateTokenForUser(userWithMarker(null));
        assertNull(provider.getTenantFromJWT(token));
    }

    @Test
    @DisplayName("generateTokenForUser: an empty tenant marker behaves like null")
    void tokenForUserWithBlankTenantHasNoClaim() {
        String token = provider.generateTokenForUser(userWithMarker("   "));
        assertNull(provider.getTenantFromJWT(token));
    }

    @Test
    @DisplayName("generateToken(Authentication, tenantId): the claim is issued")
    void loginTokenCarriesTenantClaim() {
        String token = provider.generateToken(authenticationFor("alice"), "acme");
        assertEquals("acme", provider.getTenantFromJWT(token));
        assertEquals("alice", provider.getUsernameFromJWT(token));
    }

    @Test
    @DisplayName("generateToken(Authentication, null): no claim, so null (the resolver falls back to 'default')")
    void loginTokenWithoutTenantHasNoClaim() {
        String token = provider.generateToken(authenticationFor("alice"), null);
        assertNull(provider.getTenantFromJWT(token));
    }

    @Test
    @DisplayName("The old single-parameter path generateToken(Authentication) stays unchanged without a claim")
    void legacySingleArgOverloadIssuesNoClaim() {
        String token = provider.generateToken(authenticationFor("alice"));
        assertNull(provider.getTenantFromJWT(token));
        assertEquals("alice", provider.getUsernameFromJWT(token));
    }

    @Test
    @DisplayName("Existing claims (subject, roles) survive next to the tenant claim")
    void otherClaimsUnaffectedByTenantClaim() {
        String token = provider.generateTokenForUser(userWithMarker("acme"));
        assertEquals("alice", provider.getUsernameFromJWT(token));
        assertEquals(Long.valueOf(42L), provider.getUserIdFromJWT(token));
        assertTrue(provider.getRolesFromJWT(token).contains("ROLE_USER"));
    }

    @Test
    @DisplayName("getTenantFromJWT: a broken token is swallowed, so null")
    void unparsableTokenYieldsNull() {
        assertNull(provider.getTenantFromJWT("not.a.jwt"));
    }
}

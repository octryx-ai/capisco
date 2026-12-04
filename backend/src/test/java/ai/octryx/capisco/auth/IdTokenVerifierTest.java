package ai.octryx.capisco.auth;

import ai.octryx.capisco.auth.data.OAuthProvider;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.interfaces.RSAPublicKey;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Base64;
import java.util.Date;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

/** Forged, replayed or misdirected ID tokens never sign anybody in; only a token of the provider's key does. */
class IdTokenVerifierTest {

    static final String ISSUER = "https://idp.example";
    static final String CLIENT = "capisco-client";
    static final String NONCE = "nonce-of-this-sign-in";

    final KeyPair idp = Jwts.SIG.RS256.keyPair().build();
    final KeyPair attacker = Jwts.SIG.RS256.keyPair().build();
    final AtomicReference<String> jwks = new AtomicReference<>(jwks("k1", idp));
    final AtomicInteger fetches = new AtomicInteger();
    final Instant now = Instant.parse("2026-12-04T10:00:00Z");
    final IdTokenVerifier verifier = new IdTokenVerifier(uri -> {
        fetches.incrementAndGet();
        return jwks.get();
    }, Clock.fixed(now, ZoneId.of("UTC")));
    final OAuthProvider provider = provider();

    static OAuthProvider provider() {
        OAuthProvider p = new OAuthProvider();
        p.setName("IdP");
        p.setClientId(CLIENT);
        p.setIssuerUri(ISSUER);
        p.setJwkSetUri("https://idp.example/jwks");
        return p;
    }

    static String jwks(String kid, KeyPair pair) {
        RSAPublicKey pub = (RSAPublicKey) pair.getPublic();
        Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
        return "{\"keys\":[{\"kty\":\"RSA\",\"use\":\"sig\",\"alg\":\"RS256\",\"kid\":\"" + kid + "\",\"n\":\""
                + b64.encodeToString(unsigned(pub.getModulus().toByteArray())) + "\",\"e\":\""
                + b64.encodeToString(unsigned(pub.getPublicExponent().toByteArray())) + "\"}]}";
    }

    private static byte[] unsigned(byte[] b) {
        return b.length > 1 && b[0] == 0 ? java.util.Arrays.copyOfRange(b, 1, b.length) : b;
    }

    io.jsonwebtoken.JwtBuilder token(String kid) {
        return Jwts.builder().header().keyId(kid).and()
                .issuer(ISSUER).audience().add(CLIENT).and().subject("user-1")
                .claim("nonce", NONCE).claim("email", "a@corp.example").claim("email_verified", true)
                .issuedAt(Date.from(now)).expiration(Date.from(now.plus(Duration.ofMinutes(5))));
    }

    String signed(io.jsonwebtoken.JwtBuilder b, KeyPair pair) {
        return b.signWith(pair.getPrivate(), Jwts.SIG.RS256).compact();
    }

    @Test
    @DisplayName("A token signed by the provider's key, for this client, issuer and nonce, is accepted")
    void valid() {
        Map<String, Object> claims = verifier.verify(signed(token("k1"), idp), provider, NONCE);
        assertEquals("user-1", claims.get("sub"));
    }

    @Test
    @DisplayName("A token the attacker signed with an own key (same kid) is refused")
    void forgedSignature() {
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class,
                () -> verifier.verify(signed(token("k1"), attacker), provider, NONCE));
    }

    @Test
    @DisplayName("An unsigned token (alg none), as the old decoder accepted it, is refused")
    void unsigned() {
        String header = b64("{\"alg\":\"none\",\"kid\":\"k1\"}");
        String body = b64("{\"iss\":\"" + ISSUER + "\",\"aud\":\"" + CLIENT + "\",\"sub\":\"admin\",\"nonce\":\"" + NONCE
                + "\",\"exp\":" + now.plusSeconds(300).getEpochSecond() + "}");
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class,
                () -> verifier.verify(header + "." + body + ".", provider, NONCE));
    }

    @Test
    @DisplayName("HS256 with the client secret as key is refused (algorithm confusion)")
    void symmetricRefused() {
        provider.setClientSecret("a-client-secret-that-is-long-enough-for-hs256!!");
        String hs = token("k1").signWith(Keys.hmacShaKeyFor(
                provider.getClientSecret().getBytes(StandardCharsets.UTF_8)), Jwts.SIG.HS256).compact();
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class, () -> verifier.verify(hs, provider, NONCE));
    }

    @Test
    @DisplayName("Wrong issuer, wrong audience, foreign azp, expired or replayed (nonce) tokens are refused")
    void claimChecks() {
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class,
                () -> verifier.verify(signed(token("k1").issuer("https://evil.example"), idp), provider, NONCE));
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class, () -> verifier.verify(signed(
                token("k1").audience().single("other-client"), idp), provider, NONCE));
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class, () -> verifier.verify(signed(
                token("k1").audience().add("other-client").and(), idp), provider, NONCE));
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class, () -> verifier.verify(signed(
                token("k1").expiration(Date.from(now.minus(Duration.ofMinutes(5)))), idp), provider, NONCE));
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class,
                () -> verifier.verify(signed(token("k1"), idp), provider, "another-sign-in"));
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class,
                () -> verifier.verify(signed(token("k1"), idp), provider, null));
    }

    @Test
    @DisplayName("No ID token, or a provider without issuer, means no sign-in")
    void missingPieces() {
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class, () -> verifier.verify(null, provider, NONCE));
        provider.setIssuerUri(null);
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class,
                () -> verifier.verify(signed(token("k1"), idp), provider, NONCE));
    }

    @Test
    @DisplayName("A rotated key is fetched again; the key set is cached otherwise")
    void keyRotation() {
        verifier.verify(signed(token("k1"), idp), provider, NONCE);
        verifier.verify(signed(token("k1"), idp), provider, NONCE);
        assertEquals(1, fetches.get());
        KeyPair rotated = Jwts.SIG.RS256.keyPair().build();
        jwks.set(jwks("k2", rotated));
        // Within REFETCH_MS of the last fetch an unknown kid is refused without hammering the provider.
        assertThrows(IdTokenVerifier.InvalidIdTokenException.class,
                () -> verifier.verify(signed(token("k2"), rotated), provider, NONCE));
        IdTokenVerifier later = new IdTokenVerifier(uri -> jwks.get(), Clock.fixed(now, ZoneId.of("UTC")));
        assertEquals("user-1", later.verify(signed(token("k2"), rotated), provider, NONCE).get("sub"));
    }

    private static String b64(String json) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(json.getBytes(StandardCharsets.UTF_8));
    }
}

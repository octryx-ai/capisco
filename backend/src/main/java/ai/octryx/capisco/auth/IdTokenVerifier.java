package ai.octryx.capisco.auth;

import ai.octryx.capisco.auth.data.OAuthProvider;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwsHeader;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.LocatorAdapter;
import io.jsonwebtoken.security.Jwk;
import io.jsonwebtoken.security.JwkSet;
import io.jsonwebtoken.security.Jwks;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.security.Key;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;

/**
 * Verifies an OpenID Connect ID token: signature by a key of the provider's JWKS, iss, aud/azp, exp and nonce.
 * There is no switch to skip it - a sign-in without a valid ID token does not happen.
 */
@Component
public class IdTokenVerifier {

    /** Asymmetric algorithms only: HS* would make the public client id/secret a signing key, "none" signs nothing. */
    static final Set<String> ALGORITHMS = Set.of("RS256", "RS384", "RS512", "PS256", "PS384", "PS512",
            "ES256", "ES384", "ES512");
    static final long CACHE_MS = 15 * 60_000L;
    static final long REFETCH_MS = 30_000L;
    static final long SKEW_SECONDS = 60;

    /** A refused ID token; the message names the failed check, never token content. */
    public static class InvalidIdTokenException extends RuntimeException {
        public InvalidIdTokenException(String message) {
            super(message);
        }

        public InvalidIdTokenException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    private record Cached(JwkSet keys, long fetchedAt) { }

    private final Function<String, String> fetchJwks;
    private final Clock clock;
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    public IdTokenVerifier() {
        this(IdTokenVerifier::httpGet, Clock.systemUTC());
    }

    IdTokenVerifier(Function<String, String> fetchJwks, Clock clock) {
        this.fetchJwks = fetchJwks;
        this.clock = clock;
    }

    /** The claims of a valid ID token for {@code provider} that carries {@code nonce}; throws otherwise. */
    public Map<String, Object> verify(String idToken, OAuthProvider provider, String nonce) {
        if (idToken == null || idToken.isBlank()) {
            throw new InvalidIdTokenException("The identity provider returned no ID token (is the scope 'openid' set?).");
        }
        String issuer = provider.getIssuerUri();
        String jwkSetUri = provider.getJwkSetUri();
        if (issuer == null || issuer.isBlank() || jwkSetUri == null || jwkSetUri.isBlank()) {
            throw new InvalidIdTokenException("The provider needs an issuer URI and a JWK set URI.");
        }
        Claims claims;
        try {
            claims = Jwts.parser()
                    .keyLocator(new LocatorAdapter<Key>() {
                        @Override
                        protected Key locate(JwsHeader header) {
                            return keyFor(jwkSetUri.trim(), header);
                        }
                    })
                    .requireIssuer(issuer.trim())
                    .clockSkewSeconds(SKEW_SECONDS)
                    .clock(() -> new Date(clock.millis()))
                    .build()
                    .parseSignedClaims(idToken)
                    .getPayload();
        } catch (InvalidIdTokenException e) {
            throw e;
        } catch (RuntimeException e) {
            throw new InvalidIdTokenException("The ID token is not valid: " + e.getClass().getSimpleName(), e);
        }
        checkAudience(claims, provider.getClientId());
        if (claims.getExpiration() == null) {
            throw new InvalidIdTokenException("The ID token has no expiry.");
        }
        String got = claims.get("nonce", String.class);
        if (nonce == null || got == null
                || !MessageDigest.isEqual(nonce.getBytes(StandardCharsets.UTF_8), got.getBytes(StandardCharsets.UTF_8))) {
            throw new InvalidIdTokenException("The ID token does not belong to this sign-in (nonce).");
        }
        if (claims.getSubject() == null || claims.getSubject().isBlank()) {
            throw new InvalidIdTokenException("The ID token has no subject.");
        }
        return new HashMap<>(claims);
    }

    static void checkAudience(Claims claims, String clientId) {
        Set<String> audience = claims.getAudience();
        if (clientId == null || audience == null || !audience.contains(clientId)) {
            throw new InvalidIdTokenException("The ID token was issued for another client (aud).");
        }
        // Several audiences: the authorized party has to be this client (OIDC Core 3.1.3.7).
        Object azp = claims.get("azp");
        if ((audience.size() > 1 || azp != null) && !clientId.equals(azp)) {
            throw new InvalidIdTokenException("The ID token was issued for another client (azp).");
        }
    }

    private Key keyFor(String jwkSetUri, JwsHeader header) {
        String alg = header.getAlgorithm();
        if (alg == null || !ALGORITHMS.contains(alg)) {
            throw new InvalidIdTokenException("The ID token algorithm is not accepted: " + alg);
        }
        String kid = header.getKeyId();
        Key key = find(keys(jwkSetUri, false), kid);
        if (key == null) {
            // A key rotation: fetch again, at most every REFETCH_MS.
            key = find(keys(jwkSetUri, true), kid);
        }
        if (key == null) {
            throw new InvalidIdTokenException("The ID token is signed with an unknown key.");
        }
        return key;
    }

    private static Key find(JwkSet set, String kid) {
        if (set == null) {
            return null;
        }
        Key only = null;
        int count = 0;
        for (Jwk<?> jwk : set.getKeys()) {
            if (jwk.get("use") != null && !"sig".equals(jwk.get("use"))) {
                continue;
            }
            count++;
            if (kid != null && kid.equals(jwk.getId())) {
                return jwk.toKey();
            }
            only = jwk.toKey();
        }
        // Without a kid only an unambiguous single signing key is used.
        return kid == null && count == 1 ? only : null;
    }

    private JwkSet keys(String uri, boolean refresh) {
        long now = clock.millis();
        Cached cached = cache.get(uri);
        boolean stale = cached == null || now - cached.fetchedAt() > CACHE_MS;
        boolean mayRefetch = cached == null || now - cached.fetchedAt() > REFETCH_MS;
        if (stale || (refresh && mayRefetch)) {
            try {
                JwkSet set = Jwks.setParser().build().parse(fetchJwks.apply(uri));
                cached = new Cached(set, now);
                cache.put(uri, cached);
            } catch (RuntimeException e) {
                if (cached == null) {
                    throw new InvalidIdTokenException("The provider's keys could not be loaded.", e);
                }
            }
        }
        return cached.keys();
    }

    private static String httpGet(String uri) {
        java.net.URI parsed = java.net.URI.create(uri);
        boolean local = "localhost".equals(parsed.getHost()) || "127.0.0.1".equals(parsed.getHost());
        if (!"https".equals(parsed.getScheme()) && !("http".equals(parsed.getScheme()) && local)) {
            throw new InvalidIdTokenException("The JWK set URI must use https.");
        }
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(10_000);
        String body = new RestTemplate(factory).getForObject(uri, String.class);
        if (body == null || body.length() > 1_000_000) {
            throw new InvalidIdTokenException("The provider's key set is empty or too large.");
        }
        return body;
    }
}

package ai.octryx.capisco.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * The state of one OAuth sign-in, carried with the PKCE verifier, provider and redirect URI in a signed HttpOnly cookie.
 * The callback is accepted only with the matching cookie (no login CSRF); stateless, so it works on every instance.
 */
@Component
public class OAuthLoginState {

    /** Name of the HttpOnly cookie that binds the sign-in to the browser. */
    public static final String COOKIE = "capisco_oauth_login";

    /** How long a started sign-in may take until the callback. */
    public static final Duration TTL = Duration.ofMinutes(10);

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder B64D = Base64.getUrlDecoder();

    private final byte[] key;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public OAuthLoginState(@Value("${app.jwt.secret}") String jwtSecret) {
        this(jwtSecret, Clock.systemUTC());
    }

    OAuthLoginState(String jwtSecret, Clock clock) {
        if (jwtSecret == null || jwtSecret.isBlank()) {
            throw new IllegalStateException("app.jwt.secret is not set");
        }
        // A key of its own, derived from the JWT secret: a state cookie is never a valid token and vice versa.
        this.key = hmac(jwtSecret.trim().getBytes(StandardCharsets.UTF_8),
                "capisco-oauth-login-state".getBytes(StandardCharsets.UTF_8));
        this.clock = clock;
    }

    /** A started sign-in: the values for the authorization request and the cookie that binds them. */
    public record Started(String state, String codeChallenge, String nonce, String cookieValue) { }

    /** What a verified callback may use: provider, PKCE verifier, redirect URI and the nonce the ID token must carry. */
    public record Pending(long providerId, String codeVerifier, String redirectUri, String nonce) { }

    public Started start(long providerId, String redirectUri) {
        String state = random();
        String verifier = random() + random();
        String nonce = random();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("p", providerId);
        body.put("s", state);
        body.put("v", verifier);
        body.put("r", redirectUri);
        body.put("n", nonce);
        body.put("e", clock.millis() + TTL.toMillis());
        try {
            String payload = B64.encodeToString(JSON.writeValueAsBytes(body));
            String cookie = payload + "." + B64.encodeToString(hmac(key, payload.getBytes(StandardCharsets.US_ASCII)));
            return new Started(state, challenge(verifier), nonce, cookie);
        } catch (Exception e) {
            throw new IllegalStateException("The sign-in could not be started", e);
        }
    }

    /**
     * The pending sign-in when {@code cookieValue} is an unexpired cookie of this
     * application whose state equals {@code state}; empty otherwise.
     */
    public Optional<Pending> verify(String state, String cookieValue) {
        if (state == null || state.isBlank() || cookieValue == null || cookieValue.isBlank()) {
            return Optional.empty();
        }
        int dot = cookieValue.indexOf('.');
        if (dot <= 0 || dot == cookieValue.length() - 1) {
            return Optional.empty();
        }
        String payload = cookieValue.substring(0, dot);
        try {
            byte[] given = B64D.decode(cookieValue.substring(dot + 1));
            if (!MessageDigest.isEqual(given, hmac(key, payload.getBytes(StandardCharsets.US_ASCII)))) {
                return Optional.empty();
            }
            Map<?, ?> body = JSON.readValue(B64D.decode(payload), Map.class);
            long expires = ((Number) body.get("e")).longValue();
            if (clock.millis() > expires) {
                return Optional.empty();
            }
            String expected = String.valueOf(body.get("s"));
            if (!MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), state.getBytes(StandardCharsets.UTF_8))) {
                return Optional.empty();
            }
            Object redirect = body.get("r");
            Object nonce = body.get("n");
            if (!(nonce instanceof String n) || n.isBlank()) {
                return Optional.empty();
            }
            return Optional.of(new Pending(((Number) body.get("p")).longValue(), String.valueOf(body.get("v")),
                    redirect == null ? null : String.valueOf(redirect), n));
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    /** The PKCE S256 challenge of a verifier (RFC 7636). */
    static String challenge(String verifier) {
        try {
            return B64.encodeToString(MessageDigest.getInstance("SHA-256")
                    .digest(verifier.getBytes(StandardCharsets.US_ASCII)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String random() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return B64.encodeToString(bytes);
    }

    private static byte[] hmac(byte[] key, byte[] data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(data);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}

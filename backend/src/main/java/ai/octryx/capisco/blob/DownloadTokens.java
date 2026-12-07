package ai.octryx.capisco.blob;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;

/**
 * Short signed download links: blob, user, expiry and inline flag under an HMAC. The key derives from
 * {@code app.attachments.token-key} or the JWT secret, so every instance accepts every other's tokens.
 */
@Component
public class DownloadTokens {

    public record Grant(String blobUid, String username, Instant expiresAt, boolean inline) {
    }

    private static final Base64.Encoder ENCODE = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DECODE = Base64.getUrlDecoder();

    private final byte[] key;

    public DownloadTokens(@Value("${app.attachments.token-key:}") String configured,
                          @Value("${app.jwt.secret:}") String jwtSecret) {
        String secret = configured != null && !configured.isBlank() ? configured : jwtSecret;
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("Download tokens need app.attachments.token-key or app.jwt.secret");
        }
        this.key = hmac(secret.getBytes(StandardCharsets.UTF_8), "capisco-blob-download".getBytes(StandardCharsets.UTF_8));
    }

    public String issue(Grant grant) {
        String payload = grant.blobUid() + "|" + grant.username() + "|" + grant.expiresAt().getEpochSecond() + "|"
                + (grant.inline() ? 1 : 0);
        byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
        return ENCODE.encodeToString(bytes) + "." + ENCODE.encodeToString(hmac(key, bytes));
    }

    /** The grant of a valid, unexpired token; empty for anything else. */
    public Optional<Grant> verify(String token, Instant now) {
        if (token == null || token.length() > 600) return Optional.empty();
        int dot = token.indexOf('.');
        if (dot <= 0) return Optional.empty();
        try {
            byte[] payload = DECODE.decode(token.substring(0, dot));
            byte[] signature = DECODE.decode(token.substring(dot + 1));
            if (!MessageDigest.isEqual(signature, hmac(key, payload))) return Optional.empty();
            String[] parts = new String(payload, StandardCharsets.UTF_8).split("\\|", -1);
            if (parts.length != 4) return Optional.empty();
            Instant expires = Instant.ofEpochSecond(Long.parseLong(parts[2]));
            if (!now.isBefore(expires)) return Optional.empty();
            return Optional.of(new Grant(parts[0], parts[1], expires, "1".equals(parts[3])));
        } catch (IllegalArgumentException malformed) {
            return Optional.empty();
        }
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

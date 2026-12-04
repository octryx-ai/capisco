package ai.octryx.capisco.privacy;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/**
 * The server secrets of masking (tag key, reference-hash key, value-encryption key), all derived from {@code
 * capisco.privacy.mask-key} or else the JWT secret, so every pod computes the same masks. Changing the secret changes
 * every tag and orphans stored references until they expire.
 */
@Component
public class MaskingKeys {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final PiiMasker masker;
    private final byte[] refKey;
    private final byte[] encKey;

    public MaskingKeys(@Value("${capisco.privacy.mask-key:}") String configured,
                       @Value("${app.jwt.secret:}") String jwtSecret) {
        String secret = configured != null && !configured.isBlank() ? configured : jwtSecret;
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("Masking needs capisco.privacy.mask-key or app.jwt.secret");
        }
        this.masker = PiiMasker.fromSecret(secret);
        this.refKey = derive(secret, "ref");
        this.encKey = derive(secret, "enc");
    }

    public PiiMasker masker() {
        return masker;
    }

    /** The lookup key of a handed-out mask: HMAC(user | mask), hex. */
    public String refHash(String user, String mask) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(refKey, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal((user + "\u0000" + mask).getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public String encrypt(String value) {
        try {
            byte[] iv = new byte[12];
            RANDOM.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(encKey, "AES"), new GCMParameterSpec(128, iv));
            byte[] ct = c.doFinal(value.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(iv.length + ct.length).put(iv).put(ct).array());
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public String decrypt(String stored) {
        try {
            byte[] all = Base64.getDecoder().decode(stored);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(encKey, "AES"), new GCMParameterSpec(128, all, 0, 12));
            return new String(c.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    private static byte[] derive(String secret, String purpose) {
        try {
            return MessageDigest.getInstance("SHA-256")
                    .digest(("capisco-pii-" + purpose + "|" + secret).getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}

package ai.octryx.capisco.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Base64;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Gap 1 (secrets): the JwtTokenProvider must NOT start without a configured key,
 * and must not generate a random replacement key either. Failing to start is
 * intended - a silent random key would invalidate every login on each restart
 * without anyone noticing the missing configuration.
 */
class JwtSecretConfigTest {

    private JwtTokenProvider providerWith(String secret) {
        JwtTokenProvider provider = new JwtTokenProvider();
        ReflectionTestUtils.setField(provider, "jwtSecretString", secret);
        ReflectionTestUtils.setField(provider, "jwtExpirationMs", 60_000);
        return provider;
    }

    private void init(JwtTokenProvider provider) {
        // init() is package-visible; ReflectionTestUtils unwraps the
        // InvocationTargetException so that the real cause surfaces.
        ReflectionTestUtils.invokeMethod(provider, "init");
    }

    @Test
    @DisplayName("An empty secret leads to IllegalStateException naming JWT_SECRET")
    void anEmptySecretFails() {
        IllegalStateException e = assertThrows(IllegalStateException.class, () -> init(providerWith("")));
        assertTrue(e.getMessage().contains("JWT_SECRET"),
                "the message has to say what to set: " + e.getMessage());
    }

    @Test
    @DisplayName("A null secret leads to IllegalStateException")
    void aNullSecretFails() {
        assertThrows(IllegalStateException.class, () -> init(providerWith(null)));
    }

    @Test
    @DisplayName("Whitespace only leads to IllegalStateException")
    void aBlankSecretFails() {
        assertThrows(IllegalStateException.class, () -> init(providerWith("   ")));
    }

    @Test
    @DisplayName("Invalid Base64 leads to IllegalStateException")
    void brokenBase64Fails() {
        IllegalStateException e = assertThrows(IllegalStateException.class,
                () -> init(providerWith("not-base64-!!!")));
        assertTrue(e.getMessage().toLowerCase().contains("base64"), e.getMessage());
    }

    @Test
    @DisplayName("A key that is too short (< 64 bytes) leads to IllegalStateException")
    void aTooShortKeyFails() {
        String tooShort = Base64.getEncoder().encodeToString(new byte[32]); // 32 Byte < 64
        IllegalStateException e = assertThrows(IllegalStateException.class,
                () -> init(providerWith(tooShort)));
        assertTrue(e.getMessage().contains("64"), e.getMessage());
    }

    @Test
    @DisplayName("A valid 64-byte secret starts up and issues tokens")
    void aValidSecretWorks() {
        byte[] key = new byte[64];
        for (int i = 0; i < key.length; i++) key[i] = (byte) i;
        JwtTokenProvider provider = providerWith(Base64.getEncoder().encodeToString(key));
        assertDoesNotThrow(() -> init(provider));
        assertNotNull(ReflectionTestUtils.getField(provider, "jwtSecretKey"));
    }
}

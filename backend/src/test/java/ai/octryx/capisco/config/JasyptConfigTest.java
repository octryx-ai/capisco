package ai.octryx.capisco.config;

import org.jasypt.encryption.pbe.PooledPBEStringEncryptor;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Gap 1 (secrets): the Jasypt encryptor must NOT be built without a configured
 * password. Otherwise the application would run with a default sitting in the
 * repository - which, for the credentials stored in the database, would amount
 * to no encryption at all.
 */
class JasyptConfigTest {

    private PooledPBEStringEncryptor build(String password) {
        JasyptConfig config = new JasyptConfig();
        ReflectionTestUtils.setField(config, "encryptorPassword", password);
        return config.stringEncryptor();
    }

    @Test
    @DisplayName("An empty password leads to IllegalStateException naming JASYPT_ENCRYPTOR_PASSWORD")
    void anEmptyPasswordFails() {
        IllegalStateException e = assertThrows(IllegalStateException.class, () -> build(""));
        assertTrue(e.getMessage().contains("JASYPT_ENCRYPTOR_PASSWORD"), e.getMessage());
    }

    @Test
    @DisplayName("A null password leads to IllegalStateException")
    void aNullPasswordFails() {
        assertThrows(IllegalStateException.class, () -> build(null));
    }

    @Test
    @DisplayName("Whitespace only leads to IllegalStateException")
    void aBlankPasswordFails() {
        assertThrows(IllegalStateException.class, () -> build("   "));
    }

    @Test
    @DisplayName("With a password set the encryptor works (roundtrip)")
    void aPasswordThatWasSetWorks() {
        PooledPBEStringEncryptor enc = build("irgendein-langes-testpasswort");
        assertNotNull(enc);
        String plaintext = "secret-123";
        String cipher = enc.encrypt(plaintext);
        assertEquals(plaintext, enc.decrypt(cipher));
    }
}

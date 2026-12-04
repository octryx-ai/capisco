package ai.octryx.capisco.util;

import org.jasypt.encryption.StringEncryptor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
public class SecretEncryption {
    
    private static final Logger log = LoggerFactory.getLogger(SecretEncryption.class);
    
    private final StringEncryptor encryptor;
    
    @Autowired
    public SecretEncryption(StringEncryptor encryptor) {
        this.encryptor = encryptor;
    }
    
    /**
     * Encrypts a plain text string
     * @param plainText the text to encrypt
     * @return the encrypted text, or null if encryption fails
     */
    public String encrypt(String plainText) {
        if (plainText == null || plainText.trim().isEmpty()) {
            return null;
        }
        
        try {
            return encryptor.encrypt(plainText);
        } catch (Exception e) {
            log.error("Error encrypting value", e);
            return null;
        }
    }
    
    /**
     * Decrypts an encrypted string
     * @param encryptedText the text to decrypt
     * @return the decrypted text, or null if decryption fails
     */
    public String decrypt(String encryptedText) {
        if (encryptedText == null || encryptedText.trim().isEmpty()) {
            log.warn("Attempted to decrypt null or empty string");
            return null;
        }
        
        try {
            String decrypted = encryptor.decrypt(encryptedText);
            if (decrypted == null) {
                log.warn("Decryption returned null value for non-null input");
                return null;
            }
            log.debug("Successfully decrypted value (length: {})", decrypted.length());
            return decrypted;
        } catch (Exception e) {
            log.error("Error decrypting value: {}", e.getMessage());
            return null;
        }
    }
    
    /**
     * Determines if a string is encrypted by attempting to decrypt it
     * @param text the text to check
     * @return true if the text appears to be encrypted, false otherwise
     */
    public boolean isEncrypted(String text) {
        if (text == null || text.trim().isEmpty()) {
            return false;
        }
        
        try {
            encryptor.decrypt(text);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}

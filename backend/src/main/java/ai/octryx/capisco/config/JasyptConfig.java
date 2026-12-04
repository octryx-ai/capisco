package ai.octryx.capisco.config;

import org.jasypt.encryption.pbe.PooledPBEStringEncryptor;
import org.jasypt.encryption.pbe.config.SimpleStringPBEConfig;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

@Configuration
public class JasyptConfig {

    /**
     * A hint for operations when the password is missing.
     * Names the danger of changing it afterwards explicitly - whoever reads this
     * message is usually facing exactly that question.
     */
    static final String MISSING =
            "jasypt.encryptor.password is not set. The application will not start without this "
            + "password, because it could otherwise neither read nor write the credentials "
            + "stored in the database (data sources, service connections, cloud accounts). "
            + "Set the environment variable JASYPT_ENCRYPTOR_PASSWORD. "
            + "Locally the value can also go into backend/.env (KEY=value, not in the repository). "
            + "CAUTION: existing values are encrypted with the previous password - "
            + "changing it without re-encrypting makes them irretrievably unreadable.";

    // Empty default in application.yml: a working default would be a published
    // key and therefore no encryption at all.
    @Value("${jasypt.encryptor.password:}")
    private String encryptorPassword;

    @Bean("jasyptStringEncryptor")
    @Primary
    public PooledPBEStringEncryptor stringEncryptor() {
        if (encryptorPassword == null || encryptorPassword.isBlank()) {
            throw new IllegalStateException(MISSING);
        }
        PooledPBEStringEncryptor encryptor = new PooledPBEStringEncryptor();
        SimpleStringPBEConfig config = new SimpleStringPBEConfig();
        config.setPassword(encryptorPassword);
        config.setAlgorithm("PBEWITHHMACSHA512ANDAES_256");
        config.setKeyObtentionIterations("1000");
        config.setPoolSize("1");
        config.setProviderName("SunJCE");
        config.setSaltGeneratorClassName("org.jasypt.salt.RandomSaltGenerator");
        config.setIvGeneratorClassName("org.jasypt.iv.RandomIvGenerator");
        config.setStringOutputType("base64");
        encryptor.setConfig(config);
        return encryptor;
    }
}

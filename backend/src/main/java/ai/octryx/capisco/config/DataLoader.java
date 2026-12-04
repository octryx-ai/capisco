package ai.octryx.capisco.config;

import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.Set;

/**
 * Creates the built-in {@code admin} when no account with that username exists, with a password to change at first sign-in.
 * A failure is logged and never stops the start.
 */
@Component
public class DataLoader implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataLoader.class);

    /** The built-in administrator; never created or taken over through single sign-on. */
    public static final String DEFAULT_USERNAME = "admin";
    private static final String DEFAULT_EMAIL = "admin@example.com";

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    /** APP_ADMIN_INITIAL_PASSWORD - only used when the admin is first created; empty means a random one is generated. */
    @org.springframework.beans.factory.annotation.Value("${app.admin.initial-password:}")
    private String initialPassword;

    private static final java.security.SecureRandom RANDOM = new java.security.SecureRandom();
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

    @Override
    public void run(String... args) {
        try {
            createDefaultAdminUser();
        } catch (RuntimeException e) {
            // Logged and survived. Whoever needs it will find this line; nobody
            // needs an installation that will not come up over a default.
            log.warn("Default administrator could not be created: {}."
                    + " The application starts without it.", e.getMessage());
        }
    }

    void createDefaultAdminUser() {
        if (userRepository.existsByUsername(DEFAULT_USERNAME)) {
            flagIfStillOnInitialPassword();
            return;
        }
        if (userRepository.existsByEmail(DEFAULT_EMAIL)) {
            // Same account under another name - leave it alone.
            return;
        }
        User adminUser = new User();
        adminUser.setEmail(DEFAULT_EMAIL);
        adminUser.setUsername(DEFAULT_USERNAME);
        boolean generated = initialPassword == null || initialPassword.isBlank();
        String password = generated ? randomPassword() : initialPassword;
        adminUser.setPassword(passwordEncoder.encode(password));
        adminUser.setFirstName("Default");
        adminUser.setLastName("Admin");
        adminUser.setActive(true);
        adminUser.setRoles(Set.of("ADMIN", "USER"));
        // A known password: it has to be replaced at the first sign-in.
        adminUser.setMustChangePassword(true);

        userRepository.save(adminUser);
        if (generated) {
            // Printed once, never stored in plain text: whoever runs the installation reads it from the log.
            log.warn("""

                    ======================================================================
                     Default administrator '{}' created with a generated initial password:
                         {}
                     It has to be changed at the first sign-in. Set APP_ADMIN_INITIAL_PASSWORD
                     before the first start to choose it yourself.
                    ======================================================================""",
                    DEFAULT_USERNAME, password);
        } else {
            log.info("Default administrator '{}' created with APP_ADMIN_INITIAL_PASSWORD", DEFAULT_USERNAME);
        }
    }

    static String randomPassword() {
        StringBuilder sb = new StringBuilder(20);
        for (int i = 0; i < 20; i++) {
            sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }

    /**
     * An administrator still on the initial password (for instance after a
     * restore) gets the same treatment as a new one.
     */
    private void flagIfStillOnInitialPassword() {
        if (initialPassword == null || initialPassword.isBlank()) {
            return;
        }
        userRepository.findByUsername(DEFAULT_USERNAME).ifPresent(admin -> {
            if (!admin.isMustChangePassword() && admin.getLoginProvider() == null
                    && admin.getPassword() != null
                    && passwordEncoder.matches(initialPassword, admin.getPassword())) {
                admin.setMustChangePassword(true);
                userRepository.save(admin);
                log.info("Default administrator '{}' still uses the initial password;"
                        + " a change is required at the next sign-in", DEFAULT_USERNAME);
            }
        });
    }
}

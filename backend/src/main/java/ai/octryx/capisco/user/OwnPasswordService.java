package ai.octryx.capisco.user;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;

/**
 * A user changing their own password: the current one has to be known, the new
 * one has to be acceptable. A successful change clears the password-change flag.
 */
@Service
public class OwnPasswordService {

    public static final int MIN_LENGTH = 12;
    /** BCrypt reads at most 72 bytes; anything longer would be cut silently. */
    public static final int MAX_BYTES = 72;

    /** Why a change was refused; the name is the error code the API answers. */
    public enum Refusal {
        CURRENT_PASSWORD_WRONG,
        PASSWORD_TOO_SHORT,
        PASSWORD_TOO_LONG,
        PASSWORD_UNCHANGED,
        PASSWORD_NOT_ALLOWED,
        NOT_A_LOCAL_ACCOUNT
    }

    /** A refused change, carrying the code. */
    public static class RefusedException extends RuntimeException {
        private final Refusal refusal;

        public RefusedException(Refusal refusal, String message) {
            super(message);
            this.refusal = refusal;
        }

        public Refusal getRefusal() {
            return refusal;
        }
    }

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String initialAdminPassword;

    public OwnPasswordService(UserRepository userRepository,
                              PasswordEncoder passwordEncoder,
                              @Value("${app.admin.initial-password:}") String initialAdminPassword) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.initialAdminPassword = initialAdminPassword;
    }

    /** Changes the password of {@code username}; throws {@link RefusedException} when refused. */
    @Transactional
    public User change(String username, String currentPassword, String newPassword) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RefusedException(Refusal.NOT_A_LOCAL_ACCOUNT, "No local account for this session."));
        if (user.getLoginProvider() != null) {
            throw new RefusedException(Refusal.NOT_A_LOCAL_ACCOUNT,
                    "This account signs in through an external provider and has no local password.");
        }
        if (currentPassword == null || user.getPassword() == null
                || !passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new RefusedException(Refusal.CURRENT_PASSWORD_WRONG, "The current password is not correct.");
        }
        String next = newPassword == null ? "" : newPassword;
        if (next.length() < MIN_LENGTH) {
            throw new RefusedException(Refusal.PASSWORD_TOO_SHORT,
                    "The new password needs at least " + MIN_LENGTH + " characters.");
        }
        if (next.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw new RefusedException(Refusal.PASSWORD_TOO_LONG,
                    "The new password may have at most " + MAX_BYTES + " bytes.");
        }
        if (next.equals(currentPassword)) {
            throw new RefusedException(Refusal.PASSWORD_UNCHANGED,
                    "The new password has to differ from the current one.");
        }
        if (next.equalsIgnoreCase("admin") || next.equals(initialAdminPassword)) {
            throw new RefusedException(Refusal.PASSWORD_NOT_ALLOWED,
                    "The initial administrator password cannot be used.");
        }
        user.setPassword(passwordEncoder.encode(next));
        user.setMustChangePassword(false);
        // Every other session (another browser, a copied token) ends here; the
        // caller gets a fresh token with the new version.
        user.revokeSessions();
        return userRepository.save(user);
    }
}

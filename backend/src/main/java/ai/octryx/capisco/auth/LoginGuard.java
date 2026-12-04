package ai.octryx.capisco.auth;

import ai.octryx.capisco.auth.service.AuthSettingsService;
import ai.octryx.capisco.security.SlidingWindowRateLimiter;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;

/**
 * Brute-force protection of the password login: a per-account lockout after max_login_attempts failures for
 * account_lockout_time minutes, and a per-IP limit on login requests.
 */
@Component
public class LoginGuard {

    private final UserRepository users;
    private final AuthSettingsService settings;
    private final SlidingWindowRateLimiter perIp;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public LoginGuard(UserRepository users, AuthSettingsService settings,
                      @Value("${app.auth.login-rate-limit.per-ip:30}") int perIpLimit,
                      @Value("${app.auth.login-rate-limit.window-minutes:5}") int windowMinutes) {
        this(users, settings, new SlidingWindowRateLimiter(perIpLimit, Duration.ofMinutes(windowMinutes)), Clock.systemDefaultZone());
    }

    LoginGuard(UserRepository users, AuthSettingsService settings, SlidingWindowRateLimiter perIp, Clock clock) {
        this.users = users;
        this.settings = settings;
        this.perIp = perIp;
        this.clock = clock;
    }

    /** Counts a login request from {@code ip}; false when that address has used up its allowance. */
    public boolean admitIp(String ip) {
        return perIp.tryAcquire(ip);
    }

    public long retryAfterSeconds(String ip) {
        return perIp.retryAfterSeconds(ip);
    }

    /** Whether the account is locked right now; checked before the password is even looked at. */
    @Transactional(readOnly = true)
    public boolean isLocked(String username) {
        return users.findByUsername(username)
                .map(u -> u.getLockedUntil() != null && u.getLockedUntil().isAfter(LocalDateTime.now(clock)))
                .orElse(false);
    }

    /** A wrong password: after max_login_attempts failures in a row the account is locked. */
    @Transactional
    public void recordFailure(String username) {
        users.findByUsername(username).ifPresent(u -> {
            int failures = u.getFailedLoginAttempts() + 1;
            if (failures >= settings.maxLoginAttempts()) {
                u.setLockedUntil(LocalDateTime.now(clock).plusMinutes(settings.lockoutMinutes()));
                failures = 0;
            }
            u.setFailedLoginAttempts(failures);
            users.save(u);
        });
    }

    /** A successful sign-in clears the failure count and any expired lock. */
    public void recordSuccess(User user) {
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
    }
}

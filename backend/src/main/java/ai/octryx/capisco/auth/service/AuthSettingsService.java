package ai.octryx.capisco.auth.service;

import ai.octryx.capisco.auth.data.AuthSetting;
import ai.octryx.capisco.auth.data.AuthSettingRepository;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/** The authentication settings of the administration page; every value shown there is enforced somewhere. */
@Service
public class AuthSettingsService {

    private static final Logger logger = LoggerFactory.getLogger(AuthSettingsService.class);

    public static final String LOCAL_AUTH_ENABLED = "local_auth_enabled";
    public static final String OAUTH_ENABLED = "oauth_enabled";
    public static final String MAX_LOGIN_ATTEMPTS = "max_login_attempts";
    public static final String ACCOUNT_LOCKOUT_TIME = "account_lockout_time";
    public static final String JWT_EXPIRATION = "jwt_expiration";
    public static final String REGISTRATION_ENABLED = "registration_enabled";
    /** Shown once but never enforceable with stateless tokens; removed in favour of jwt_expiration. */
    static final String RETIRED_SESSION_TIMEOUT = "session_timeout";

    /** Allowed range of each numeric setting, inclusive (same bounds as the form). */
    static final Map<String, int[]> RANGES = Map.of(
            MAX_LOGIN_ATTEMPTS, new int[]{1, 10},
            ACCOUNT_LOCKOUT_TIME, new int[]{1, 1440},
            JWT_EXPIRATION, new int[]{5, 43200});

    private static final List<AuthSetting> DEFAULTS = List.of(
            new AuthSetting(LOCAL_AUTH_ENABLED, "true", "Enable username/password authentication"),
            new AuthSetting(OAUTH_ENABLED, "false", "Enable OAuth/SSO authentication"),
            new AuthSetting(MAX_LOGIN_ATTEMPTS, "5", "Maximum failed login attempts before lockout"),
            new AuthSetting(ACCOUNT_LOCKOUT_TIME, "15", "Account lockout time in minutes"),
            new AuthSetting(JWT_EXPIRATION, "480", "Session (token) validity period in minutes"),
            new AuthSetting(REGISTRATION_ENABLED, "false", "Allow the admin registration endpoint"));

    /** A setting value that is refused; the message is meant for the administrator. */
    public static class InvalidSettingException extends RuntimeException {
        public InvalidSettingException(String message) {
            super(message);
        }
    }

    private final AuthSettingRepository repository;

    @Autowired
    public AuthSettingsService(AuthSettingRepository repository) {
        this.repository = repository;
    }

    /** Adds missing defaults (also on existing installations) and drops the retired session_timeout. */
    @PostConstruct
    @Transactional
    public void initializeDefaultSettings() {
        for (AuthSetting d : DEFAULTS) {
            if (!repository.existsById(d.getKey())) {
                repository.save(new AuthSetting(d.getKey(), d.getValue(), d.getDescription()));
                logger.info("Authentication setting '{}' initialised with '{}'", d.getKey(), d.getValue());
            }
        }
        if (repository.existsById(RETIRED_SESSION_TIMEOUT)) {
            repository.deleteById(RETIRED_SESSION_TIMEOUT);
        }
    }

    @Transactional(readOnly = true)
    public List<AuthSetting> getAllSettings() {
        return repository.findAll();
    }

    @Transactional(readOnly = true)
    public Optional<AuthSetting> getSetting(String key) {
        return repository.findById(key);
    }

    @Transactional(readOnly = true)
    public String getSettingValue(String key, String defaultValue) {
        return repository.findById(key)
                .map(AuthSetting::getValue)
                .orElse(defaultValue);
    }

    public boolean localAuthEnabled() {
        return flag(LOCAL_AUTH_ENABLED, true);
    }

    public boolean oauthEnabled() {
        return flag(OAUTH_ENABLED, false);
    }

    public boolean registrationEnabled() {
        return flag(REGISTRATION_ENABLED, false);
    }

    public int maxLoginAttempts() {
        return number(MAX_LOGIN_ATTEMPTS, 5);
    }

    public int lockoutMinutes() {
        return number(ACCOUNT_LOCKOUT_TIME, 15);
    }

    /** Token lifetime in minutes (jwt_expiration). */
    public int jwtExpirationMinutes() {
        return number(JWT_EXPIRATION, 480);
    }

    private boolean flag(String key, boolean fallback) {
        String v = getSettingValue(key, null);
        return v == null ? fallback : "true".equalsIgnoreCase(v.trim());
    }

    /** The stored number clamped into its range; unreadable values fall back to the default. */
    private int number(String key, int fallback) {
        try {
            int v = Integer.parseInt(getSettingValue(key, String.valueOf(fallback)).trim());
            int[] range = RANGES.get(key);
            return range == null ? v : Math.max(range[0], Math.min(range[1], v));
        } catch (RuntimeException e) {
            return fallback;
        }
    }

    @Transactional
    public AuthSetting saveSetting(String key, String value) {
        validate(key, value);
        Optional<AuthSetting> existingSetting = repository.findById(key);
        if (existingSetting.isPresent()) {
            AuthSetting setting = existingSetting.get();
            setting.setValue(value);
            return repository.save(setting);
        }
        return repository.save(new AuthSetting(key, value));
    }

    /** Saves all or nothing: one invalid value refuses the whole list. */
    @Transactional
    public List<AuthSetting> saveSettings(List<AuthSetting> settings) {
        for (AuthSetting s : settings) {
            validate(s.getKey(), s.getValue());
        }
        return repository.saveAll(settings);
    }

    static void validate(String key, String value) {
        if (key == null || key.isBlank()) {
            throw new InvalidSettingException("A setting needs a key.");
        }
        if (RETIRED_SESSION_TIMEOUT.equals(key)) {
            throw new InvalidSettingException("session_timeout is retired; use jwt_expiration.");
        }
        int[] range = RANGES.get(key);
        if (range != null) {
            int v;
            try {
                v = Integer.parseInt(value == null ? "" : value.trim());
            } catch (NumberFormatException e) {
                throw new InvalidSettingException(key + " must be a whole number.");
            }
            if (v < range[0] || v > range[1]) {
                throw new InvalidSettingException(key + " must be between " + range[0] + " and " + range[1] + ".");
            }
        }
        if (key.endsWith("_enabled") && !"true".equals(value) && !"false".equals(value)) {
            throw new InvalidSettingException(key + " must be true or false.");
        }
    }

    @Transactional
    public boolean deleteSetting(String key) {
        if (repository.existsById(key)) {
            repository.deleteById(key);
            return true;
        }
        return false;
    }
}

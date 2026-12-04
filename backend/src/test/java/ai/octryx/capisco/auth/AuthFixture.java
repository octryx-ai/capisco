package ai.octryx.capisco.auth;

import ai.octryx.capisco.audit.service.AccessLogService;
import ai.octryx.capisco.audit.model.AccessLogEntry;
import ai.octryx.capisco.auth.data.AuthSetting;
import ai.octryx.capisco.auth.data.AuthSettingRepository;
import ai.octryx.capisco.auth.service.AuthSettingsService;
import ai.octryx.capisco.auth.trusted.TrustedHeaderSettings;
import ai.octryx.capisco.security.JwtAuthenticationFilter;
import ai.octryx.capisco.security.JwtTokenProvider;
import ai.octryx.capisco.security.RepositoryUserDetailsService;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

/** An AuthController wired with in-memory repositories, a real JWT provider, password check and JWT filter. */
class AuthFixture {

    final Map<String, User> users = new HashMap<>();
    final Map<String, AuthSetting> settingRows = new HashMap<>();
    final List<String> actions = new ArrayList<>();
    final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    final UserRepository userRepository = userRepository();
    final AuthSettingsService settings = new AuthSettingsService(settingRepository());
    final JwtTokenProvider tokens = new JwtTokenProvider();
    final RepositoryUserDetailsService details = new RepositoryUserDetailsService();
    final AuthController controller = new AuthController();
    final JwtAuthenticationFilter filter;
    long nextId = 1;

    AuthFixture(LoginGuard guard) {
        settings.initializeDefaultSettings();
        byte[] secret = new byte[64];
        for (int i = 0; i < secret.length; i++) {
            secret[i] = (byte) (i + 7);
        }
        ReflectionTestUtils.setField(tokens, "jwtSecretString", Base64.getEncoder().encodeToString(secret));
        ReflectionTestUtils.setField(tokens, "jwtExpirationMs", 60_000);
        ReflectionTestUtils.invokeMethod(tokens, "init");
        ReflectionTestUtils.invokeMethod(tokens, "setAuthSettings", settings);
        ReflectionTestUtils.setField(details, "userRepository", userRepository);
        filter = new JwtAuthenticationFilter(tokens, details);
        DaoAuthenticationProvider dao = new DaoAuthenticationProvider(details);
        dao.setPasswordEncoder(encoder);
        controller.authenticationManager = new ProviderManager(dao);
        controller.userRepository = userRepository;
        controller.passwordEncoder = encoder;
        controller.tokenProvider = tokens;
        controller.trustedHeaderSettings = new TrustedHeaderSettings(false, "X-Remote-User", "X-Remote-Groups", "", true, false, "");
        controller.authSettings = settings;
        controller.loginGuard = guard != null ? guard : new LoginGuard(userRepository, settings, 1000, 5);
        controller.accessLogService = new AccessLogService(null) {
            @Override public AccessLogEntry logAction(String s, String u, String a, String e, String m) {
                actions.add(a);
                return null;
            }
            @Override public AccessLogEntry logAuthentication(String s, String u, boolean ok, String ip) {
                actions.add(ok ? "LOGIN_OK" : "LOGIN_FAILED");
                return null;
            }
            @Override public AccessLogEntry createAccessLogEntry(String s, String u, String a, String e, String m,
                                                                 String ip, String ua, String p, String d) {
                actions.add(a);
                return null;
            }
        };
        controller.tenantContext = new TenantContextService(null, null) {
            @Override public Optional<Tenant> getCurrentTenant() { return Optional.empty(); }
            @Override public DataAccess dataAccess() { return DataAccess.ALL; }
        };
    }

    User user(String name, String password) {
        User u = new User(name, name + "@example.com", encoder.encode(password));
        u.setRoles(Set.of("USER"));
        return userRepository.save(u);
    }

    void set(String key, String value) {
        settings.saveSetting(key, value);
    }

    static MockHttpServletRequest from(String ip) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/login");
        request.setRemoteAddr(ip);
        return request;
    }

    /** The name the request is authenticated as after the JWT filter, or null. */
    String signedInAs(String token) throws Exception {
        SecurityContextHolder.clearContext();
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/applications");
        request.addHeader("Authorization", "Bearer " + token);
        AtomicReference<String> seen = new AtomicReference<>();
        MockFilterChain chain = new MockFilterChain(new jakarta.servlet.http.HttpServlet() {
            @Override
            protected void service(jakarta.servlet.http.HttpServletRequest rq, jakarta.servlet.http.HttpServletResponse rs) {
                Authentication a = SecurityContextHolder.getContext().getAuthentication();
                seen.set(a == null ? null : a.getName());
            }
        }, filter);
        try {
            chain.doFilter(request, new MockHttpServletResponse());
        } finally {
            SecurityContextHolder.clearContext();
        }
        return seen.get();
    }

    private UserRepository userRepository() {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "existsByUsername" -> users.containsKey((String) args[0]);
                    case "existsByEmail" -> users.values().stream().anyMatch(u -> args[0].equals(u.getEmail()));
                    case "findByUsername", "findWithGroupsByUsername" -> Optional.ofNullable(users.get((String) args[0]));
                    case "save" -> {
                        User u = (User) args[0];
                        if (u.getId() == null) {
                            u.setId(nextId++);
                        }
                        users.put(u.getUsername(), u);
                        yield u;
                    }
                    case "hashCode" -> System.identityHashCode(proxy);
                    case "equals" -> proxy == args[0];
                    case "toString" -> "UserRepository proxy";
                    default -> throw new UnsupportedOperationException(method.getName());
                });
    }

    @SuppressWarnings("unchecked")
    private AuthSettingRepository settingRepository() {
        return (AuthSettingRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{AuthSettingRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "findById" -> Optional.ofNullable(settingRows.get((String) args[0]));
                    case "existsById" -> settingRows.containsKey((String) args[0]);
                    case "deleteById" -> { settingRows.remove((String) args[0]); yield null; }
                    case "findAll" -> new ArrayList<>(settingRows.values());
                    case "save" -> { AuthSetting s = (AuthSetting) args[0]; settingRows.put(s.getKey(), s); yield s; }
                    case "saveAll" -> {
                        ((Iterable<AuthSetting>) args[0]).forEach(s -> settingRows.put(s.getKey(), s));
                        yield args[0];
                    }
                    case "hashCode" -> System.identityHashCode(proxy);
                    case "equals" -> proxy == args[0];
                    case "toString" -> "AuthSettingRepository proxy";
                    default -> throw new UnsupportedOperationException(method.getName());
                });
    }
}

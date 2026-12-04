package ai.octryx.capisco.auth;

import ai.octryx.capisco.audit.annotation.LogAccess;
import ai.octryx.capisco.audit.service.AccessLogService;
import ai.octryx.capisco.auth.trusted.TrustedHeaderAuthenticationFilter;
import ai.octryx.capisco.auth.AuthRequests.ChangePasswordRequest;
import ai.octryx.capisco.auth.AuthRequests.LoginRequest;
import ai.octryx.capisco.auth.AuthRequests.RegisterRequest;
import ai.octryx.capisco.auth.service.AuthSettingsService;
import ai.octryx.capisco.auth.trusted.TrustedHeaderSettings;
import ai.octryx.capisco.querymonitor.service.TraceService;
import ai.octryx.capisco.security.JwtTokenProvider;
import ai.octryx.capisco.security.PasswordChangeGate;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.user.OwnPasswordService;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = {"http://localhost:3000", "http://127.0.0.1:3000"})
public class AuthController {
    private static final Logger logger = LoggerFactory.getLogger(AuthController.class);

    @Autowired
    AuthenticationManager authenticationManager;

    @Autowired
    UserRepository userRepository;

    @Autowired
    TenantContextService tenantContext;

    @Autowired
    PasswordEncoder passwordEncoder;

    @Autowired
    JwtTokenProvider tokenProvider;

    @Autowired
    AccessLogService accessLogService;

    @Autowired
    TrustedHeaderSettings trustedHeaderSettings;

    @Autowired
    OwnPasswordService ownPasswordService;

    @Autowired
    AuthSettingsService authSettings;

    @Autowired
    LoginGuard loginGuard;

    /** Measuring points: /me runs on every page build, visibility pays off here. */
    @Autowired
    TraceService spur;

    // Logging in cannot itself require being logged in.
    @PreAuthorize("permitAll()")
    @PostMapping("/login")
    @LogAccess(action = "USER_LOGIN", details = "User authentication attempt")
    public ResponseEntity<?> authenticateUser(
            @Valid @RequestBody LoginRequest loginRequest,
            HttpServletRequest request) {
        String username = loginRequest.getUsername();
        String clientIp = ClientIp.of(request);
        if (!trustedHeaderSettings.localLoginEnabled() || !authSettings.localAuthEnabled()) {
            // A password attempt where none is accepted is worth a trace.
            accessLogService.logAction(shortId(), username, "LOGIN_REJECTED_LOCAL_DISABLED", "/api/auth/login", "POST");
            return localLoginDisabled();
        }
        if (!loginGuard.admitIp(clientIp)) {
            accessLogService.logAction(shortId(), username, "LOGIN_RATE_LIMITED", "/api/auth/login", "POST");
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header(HttpHeaders.RETRY_AFTER, String.valueOf(loginGuard.retryAfterSeconds(clientIp)))
                    .body(Map.of("code", "RATE_LIMITED", "message", "Too many sign-in attempts. Please wait and try again."));
        }
        // A locked account is refused before its password is checked, with the same answer as a wrong password.
        if (loginGuard.isLocked(username)) {
            accessLogService.logAction(shortId(), username, "LOGIN_REJECTED_LOCKED", "/api/auth/login", "POST");
            return signInFailed(username, clientIp);
        }
        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(username, loginRequest.getPassword()));
        } catch (AuthenticationException e) {
            loginGuard.recordFailure(username);
            return signInFailed(username, clientIp);
        }
        SecurityContextHolder.getContext().setAuthentication(authentication);

        // With groups: the response contains them and there is no lazy loading outside a transaction.
        User user = userRepository.findWithGroupsByUsername(username)
                .orElseThrow(() -> new IllegalStateException("User not found after authentication."));

        // An administrator-known password must be replaced first; the token then opens nothing else.
        boolean passwordChangeRequired = user.isMustChangePassword();
        String jwt = tokenProvider.generateSessionToken(authentication, user, passwordChangeRequired);

        loginGuard.recordSuccess(user);
        user.setLastLogin(LocalDateTime.now());
        userRepository.save(user);

        accessLogService.logAuthentication(shortId(), username, true, clientIp);
        return ResponseEntity.ok(sessionResponse(user, jwt, passwordChangeRequired));
    }

    /** One answer for a wrong password, an unknown name and a locked account: nothing to tell them apart. */
    private ResponseEntity<?> signInFailed(String username, String clientIp) {
        accessLogService.logAuthentication(shortId(), username, false, clientIp);
        logger.debug("Authentication failed for user {} from IP {}", username, clientIp);
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("message", "Sign-in failed. Check user name and password, or try again later."));
    }

    /** Ends every session of the caller (token version bump), on this and all other devices. */
    @PreAuthorize("isAuthenticated()")
    @PostMapping("/logout")
    public ResponseEntity<Void> logout() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        userRepository.findByUsername(username).ifPresent(user -> {
            user.revokeSessions();
            userRepository.save(user);
        });
        accessLogService.logAction(shortId(), username, "LOGOUT", "/api/auth/logout", "POST");
        return ResponseEntity.noContent().build();
    }

    /** What a successful sign-in answers - the same for the password login and the proxy session. */
    private Map<String, Object> sessionResponse(User user, String jwt, boolean passwordChangeRequired) {
        Map<String, Object> response = userFields(user);
        response.put("token", jwt);
        response.put("mustChangePassword", passwordChangeRequired);
        response.put("tenant", tenantInfo(tenantContext.getCurrentTenant()));
        // Known at login already, so the first page can explain an empty result.
        response.put("tenantAccess", tenantContext.dataAccess().name());
        return response;
    }

    private static Map<String, Object> userFields(User user) {
        Map<String, Object> response = new HashMap<>();
        response.put("id", user.getId());
        response.put("username", user.getUsername());
        response.put("email", user.getEmail());
        response.put("roles", user.getRoles().stream().map(role -> "ROLE_" + role).collect(Collectors.toList()));
        // Container and component visibility can depend on groups.
        response.put("groups", user.getGroups().stream().map(g -> g.getName()).collect(Collectors.toList()));
        return response;
    }

    /** The user's tenant for placeholders like ${user.tenant.name}; no own tenant reads as "master". */
    private static Map<String, Object> tenantInfo(Optional<Tenant> ownTenant) {
        Map<String, Object> tenantInfo = new HashMap<>();
        if (ownTenant.isPresent()) {
            tenantInfo.put("id", ownTenant.get().getId());
            tenantInfo.put("name", ownTenant.get().getName());
        } else {
            tenantInfo.put("id", null);
            tenantInfo.put("name", "master");
        }
        return tenantInfo;
    }

    private static String shortId() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private ResponseEntity<Map<String, String>> localLoginDisabled() {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("message", "Local login is disabled; sign in through the sign-in proxy"));
    }

    /** Which sign-in the login page offers. Public: it is asked before anyone is signed in. */
    @PreAuthorize("permitAll()")
    @GetMapping("/public/login-options")
    public Map<String, Object> loginOptions() {
        return Map.of(
                "localLoginEnabled", trustedHeaderSettings.localLoginEnabled(),
                "trustedHeaderEnabled", trustedHeaderSettings.enabled());
    }

    /**
     * The application token for a user the fronting sign-in proxy has signed in, asked on every load.
     * Open at this layer: the identity comes from TrustedHeaderAuthenticationFilter, without its mark this answers 401.
     */
    @PreAuthorize("permitAll()")
    @PostMapping("/trusted-session")
    public ResponseEntity<?> trustedSession(HttpServletRequest request) {
        if (!trustedHeaderSettings.enabled()) {
            return ResponseEntity.notFound().build();
        }
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || request.getAttribute(TrustedHeaderAuthenticationFilter.AUTHENTICATED_BY_HEADER) == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "No sign-in proxy identity on this request"));
        }
        User user = userRepository.findWithGroupsByUsername(authentication.getName())
                .orElseThrow(() -> new IllegalStateException("Trusted-header user vanished: " + authentication.getName()));
        String jwt = tokenProvider.generateSessionToken(authentication, user, false);
        user.setLastLogin(LocalDateTime.now());
        userRepository.save(user);
        // Recorded as a proxy sign-in on this endpoint, not as a password login.
        accessLogService.logAction(shortId(),
                user.getUsername(), "LOGIN_SUCCESS_PROXY", "/api/auth/trusted-session", "POST");
        return ResponseEntity.ok(sessionResponse(user, jwt, false));
    }

    /** Changes the caller's own password and answers a fresh, unrestricted session. */
    @PreAuthorize("isAuthenticated()")
    @PostMapping("/change-password")
    // No @LogAccess: its aspect records the arguments; the outcome is logged below without them.
    public ResponseEntity<?> changeOwnPassword(@RequestBody ChangePasswordRequest body, HttpServletRequest request) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (request.getAttribute(TrustedHeaderAuthenticationFilter.AUTHENTICATED_BY_HEADER) != null) {
            return ResponseEntity.badRequest().body(Map.of(
                    "code", OwnPasswordService.Refusal.NOT_A_LOCAL_ACCOUNT.name(),
                    "message", "Sign-in proxy sessions have no local password."));
        }
        String username = authentication.getName();
        try {
            ownPasswordService.change(username, body.getCurrentPassword(), body.getNewPassword());
        } catch (OwnPasswordService.RefusedException e) {
            accessLogService.logAction(shortId(),
                    username, "PASSWORD_CHANGE_REFUSED_" + e.getRefusal().name(), "/api/auth/change-password", "POST");
            return ResponseEntity.badRequest().body(Map.of("code", e.getRefusal().name(), "message", e.getMessage()));
        }
        User user = userRepository.findWithGroupsByUsername(username)
                .orElseThrow(() -> new IllegalStateException("User vanished: " + username));
        String jwt = tokenProvider.generateSessionToken(authentication, user, false);
        accessLogService.logAction(shortId(), username, "PASSWORD_CHANGED", "/api/auth/change-password", "POST");
        return ResponseEntity.ok(sessionResponse(user, jwt, false));
    }

    // No self-registration: an administrator creates the account, and only while registration_enabled is on.
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/register")
    @LogAccess(action = "USER_REGISTER", details = "New user registration")
    public ResponseEntity<?> registerUser(
            @Valid @RequestBody RegisterRequest registerRequest,
            HttpServletRequest request) {
        if (!trustedHeaderSettings.localLoginEnabled() || !authSettings.localAuthEnabled()) {
            return localLoginDisabled();
        }
        if (!authSettings.registrationEnabled()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Registration is disabled (setting registration_enabled)."));
        }
        String sessionId = shortId();
        String clientIp = ClientIp.of(request);

        if (userRepository.existsByUsername(registerRequest.getUsername())
                || userRepository.existsByEmail(registerRequest.getEmail())) {
            accessLogService.createAccessLogEntry(sessionId, "anonymous", "REGISTRATION_FAILED",
                    "/api/auth/register", "POST", clientIp, request.getHeader("User-Agent"),
                    "email=" + registerRequest.getEmail(), "Registration failed: name or e-mail already in use");
            return ResponseEntity
                    .badRequest()
                    .body(Map.of("message", "Error: User name or e-mail is already in use!"));
        }

        User user = new User(
                registerRequest.getUsername(),
                registerRequest.getEmail(),
                passwordEncoder.encode(registerRequest.getPassword()));
        user.setRoles(Set.of("USER"));
        // The administrator knows this password: the user has to replace it at the first sign-in.
        user.setMustChangePassword(true);
        userRepository.save(user);

        accessLogService.createAccessLogEntry(sessionId, registerRequest.getUsername(), "REGISTRATION_SUCCESS",
                "/api/auth/register", "POST", clientIp, request.getHeader("User-Agent"),
                "email=" + registerRequest.getEmail(), "User registered successfully with ID: " + user.getId());
        return ResponseEntity.ok(Map.of("message", "User registered successfully!"));
    }

    // Every logged-in user asks here for their own profile.
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/me")
    @LogAccess(action = "GET_CURRENT_USER", details = "Getting current authenticated user profile")
    public ResponseEntity<?> getCurrentUser(HttpServletRequest request) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || "anonymousUser".equals(authentication.getPrincipal())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "No authenticated user found."));
        }

        String username = authentication.getName();
        spur.open("load user", TraceService.Kind.PHASE);
        User user = userRepository.findWithGroupsByUsername(username)
                .orElseThrow(() -> new RuntimeException("Error: Authenticated user not found in database."));
        spur.close(null);

        Map<String, Object> response = userFields(user);
        spur.open("determine tenant", TraceService.Kind.PHASE);
        var ownTenant = tenantContext.getCurrentTenant();
        spur.close(null);
        response.put("tenant", tenantInfo(ownTenant));

        // Lets the UI tell a user without a tenant why they see nothing, decided where the filter is.
        spur.open("determine data access", TraceService.Kind.PHASE);
        response.put("tenantAccess", tenantContext.dataAccess().name());
        spur.close(null);

        // Whether this session is still restricted to the password change.
        response.put("mustChangePassword", Boolean.TRUE.equals(request.getAttribute(PasswordChangeGate.REQUIRED)));

        spur.open("session and audit", TraceService.Kind.PHASE);
        String sessionId = request.getSession(true).getId();
        accessLogService.logAction(sessionId, username, "VIEW_PROFILE", "/api/auth/me", "GET");
        spur.close(null);

        return ResponseEntity.ok(response);
    }
}

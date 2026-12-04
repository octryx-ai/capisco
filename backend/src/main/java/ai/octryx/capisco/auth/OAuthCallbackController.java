package ai.octryx.capisco.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import ai.octryx.capisco.auth.data.OAuthProvider;
import ai.octryx.capisco.auth.service.OAuthProviderService;
import ai.octryx.capisco.auth.service.OAuthUserService;
import ai.octryx.capisco.security.JwtTokenProvider;
import ai.octryx.capisco.user.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.*;
import java.util.stream.Collectors;

@RestController
public class OAuthCallbackController {

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.instance.InstanceRole instanceRole;

    /** Whether scheduled work belongs to this process; true when the role is not known. */
    private boolean runsJobs() {
        return instanceRole == null || instanceRole.runsJobs();
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.instance.TaskLease taskLease;

    /** Runs the work once across the cluster rather than once per pod; directly without a lease service. */
    private void once(String task, long everySeconds, Runnable work) {
        if (!runsJobs()) {
            return;
        }
        if (taskLease == null) {
            work.run();
            return;
        }
        taskLease.runExclusively(task, everySeconds, work);
    }

    private static final Logger logger = LoggerFactory.getLogger(OAuthCallbackController.class);
    private final OAuthProviderService providerService;
    private final ObjectMapper objectMapper;
    private final OAuthTokenClient tokens;
    // Fast local answer only: SharedOnce makes the single-use check of a code cluster-wide.
    private final Set<String> processedCodes = Collections.synchronizedSet(new HashSet<>());

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.instance.SharedOnce sharedOnce;

    /** Whether this pod is the first anywhere to handle this code. */
    private boolean firstToSee(String code) {
        if (!processedCodes.add(code)) {
            return false;
        }
        if (sharedOnce == null) {
            return true;
        }
        // Five minutes: an authorization code does not live longer.
        return sharedOnce.firstSighting("oauth-code", code, 5);
    }

    private void forget(String code) {
        processedCodes.remove(code);
        if (sharedOnce != null) {
            sharedOnce.forget("oauth-code", code);
        }
    }
    
    @Autowired
    private OAuthUserService oauthUserService;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @Autowired
    public OAuthCallbackController(OAuthProviderService providerService) {
        this.providerService = providerService;
        this.objectMapper = new ObjectMapper();
        this.objectMapper.enable(SerializationFeature.INDENT_OUTPUT);
        this.tokens = new OAuthTokenClient(objectMapper);
    }

    @Autowired
    private OAuthLoginState loginState;

    @Autowired
    private IdTokenVerifier idTokenVerifier;

    @Autowired
    private ai.octryx.capisco.auth.service.AuthSettingsService authSettings;

    /**
     * Starts a sign-in: state and PKCE verifier are bound to this browser by an HttpOnly cookie, the answer is the
     * authorization URL. {@code baseUrl} only fills a {@code {baseUrl}} placeholder of the provider's redirect URI.
     */
    // Public on purpose - listed in security/PublicEndpoints.
    @PreAuthorize("permitAll()")
    @PostMapping("/api/auth/prepare-oauth-login/{providerId}")
    public ResponseEntity<?> startOAuthLogin(@PathVariable Long providerId,
                                             @RequestBody(required = false) Map<String, String> body,
                                             jakarta.servlet.http.HttpServletRequest request) {
        Optional<OAuthProvider> found = providerService.findById(providerId);
        if (!authSettings.oauthEnabled() || found.isEmpty() || !found.get().isEnabled()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Provider not found"));
        }
        OAuthProvider provider = found.get();
        String redirectUri = provider.getRedirectUri();
        if (redirectUri != null && redirectUri.contains("{baseUrl}")) {
            String base = origin(body == null ? null : body.get("baseUrl"));
            if (base == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "baseUrl must be an http(s) origin"));
            }
            redirectUri = redirectUri.replace("{baseUrl}", base);
        }
        if (provider.getAuthorizationUri() == null || provider.getAuthorizationUri().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "The provider has no authorization URI"));
        }
        OAuthLoginState.Started started = loginState.start(provider.getId(), redirectUri);
        org.springframework.web.util.UriComponentsBuilder url = org.springframework.web.util.UriComponentsBuilder
                .fromUriString(provider.getAuthorizationUri())
                .queryParam("response_type", "code")
                .queryParam("client_id", provider.getClientId())
                .queryParam("state", started.state())
                .queryParam("nonce", started.nonce())
                .queryParam("code_challenge", started.codeChallenge())
                .queryParam("code_challenge_method", "S256");
        if (redirectUri != null) {
            url.queryParam("redirect_uri", redirectUri);
        }
        // OpenID Connect always: the ID token is what the callback verifies.
        TreeSet<String> scopes = new TreeSet<>(provider.getScopes() == null ? Set.of() : provider.getScopes());
        scopes.add("openid");
        url.queryParam("scope", String.join(" ", scopes));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, stateCookie(started.cookieValue(), OAuthLoginState.TTL, request).toString())
                .body(Map.of("authorizationUrl", url.encode().build().toUriString()));
    }

    /** scheme://host[:port] of an http(s) URL, or null. */
    static String origin(String baseUrl) {
        if (baseUrl == null || baseUrl.isBlank()) {
            return null;
        }
        try {
            java.net.URI uri = new java.net.URI(baseUrl.trim());
            String scheme = uri.getScheme();
            if (uri.getHost() == null || scheme == null
                    || !(scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https"))) {
                return null;
            }
            return scheme.toLowerCase(Locale.ROOT) + "://" + uri.getHost() + (uri.getPort() > 0 ? ":" + uri.getPort() : "");
        } catch (Exception e) {
            return null;
        }
    }

    private static ResponseCookie stateCookie(String value, java.time.Duration maxAge,
                                              jakarta.servlet.http.HttpServletRequest request) {
        return ResponseCookie.from(OAuthLoginState.COOKIE, value)
                .httpOnly(true)
                .secure(request != null && request.isSecure())
                .sameSite("Lax")
                .path("/")
                .maxAge(maxAge)
                .build();
    }

    // The provider's return path: the user interface hands code and state on to this endpoint. The browser has
    // no token of its own yet; the state cookie set at the start is what binds the callback to it.
    @PreAuthorize("permitAll()")
    @GetMapping("/oauth2/authorize")
    public ResponseEntity<?> handleStandardOAuthCallback(
            @RequestParam(required = false) String code,
            @RequestParam(required = false) String state,
            @RequestParam(required = false) String error,
            @CookieValue(name = OAuthLoginState.COOKIE, required = false) String stateCookie,
            jakarta.servlet.http.HttpServletRequest request) {

        if (error != null) {
            logger.warn("OAuth error received: {}", error);
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", error));
        }

        if (code == null) {
            logger.warn("No authorization code received in callback");
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "No authorization code received"));
        }

        // The state must be the one this server issued to this browser - never a value the client composed.
        Optional<OAuthLoginState.Pending> pending = loginState.verify(state, stateCookie);
        if (pending.isEmpty()) {
            logger.warn("OAuth callback refused: state missing, expired or not issued to this browser");
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "The sign-in could not be verified. Please start it again."));
        }
        String clear = stateCookie("", java.time.Duration.ZERO, request).toString();

        try {
            // Recording and asking in one statement, so two pods cannot both handle the same code.
            if (!firstToSee(code)) {
                logger.info("Authorization code has already been handled, here or on another instance");
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .header(HttpHeaders.SET_COOKIE, clear)
                        .body(Map.of("error", "This sign-in has already been processed."));
            }

            Long providerId = pending.get().providerId();
            Optional<OAuthProvider> providerOpt = providerService.findById(providerId);
            if (!authSettings.oauthEnabled() || providerOpt.isEmpty() || !providerOpt.get().isEnabled()) {
                logger.warn("OAuth provider not found or disabled: {}", providerId);
                return ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .header(HttpHeaders.SET_COOKIE, clear)
                        .body(Map.of("error", "Provider not found"));
            }

            OAuthProvider provider = providerOpt.get();
            logger.info("Processing OAuth callback for provider: {} ({})", provider.getName(), provider.getType());

            Map<String, Object> tokenResponse = tokens.exchangeCodeForToken(code, provider,
                    pending.get().redirectUri(), pending.get().codeVerifier());
            tokens.logTokenDetails(tokenResponse, provider);
            Map<String, Object> idClaims;
            try {
                idClaims = idTokenVerifier.verify(
                        tokenResponse.get("id_token") instanceof String t ? t : null, provider, pending.get().nonce());
            } catch (IdTokenVerifier.InvalidIdTokenException invalid) {
                logger.warn("OAuth sign-in refused for provider '{}': {}", provider.getName(), invalid.getMessage());
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .header(HttpHeaders.SET_COOKIE, clear)
                        .body(Map.of("error", "The sign-in could not be verified with the identity provider."));
            }
            Map<String, Object> claims = tokens.extractClaims(tokenResponse, idClaims);

            User user;
            try {
                user = oauthUserService.findOrCreateOAuthUser(claims, provider);
            } catch (OAuthUserService.OAuthAccessDeniedException denied) {
                logger.warn("OAuth sign-in not admitted: {}", denied.getMessage());
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .header(HttpHeaders.SET_COOKIE, clear)
                        .body(Map.of("error", denied.getMessage()));
            } catch (OAuthUserService.OAuthAccountConflictException conflict) {
                logger.warn("OAuth sign-in refused: {}", conflict.getMessage());
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .header(HttpHeaders.SET_COOKIE, clear)
                        .body(Map.of("error", conflict.getMessage()));
            }
            String token = jwtTokenProvider.generateTokenForUser(user);

            return ResponseEntity.ok()
                    .header(HttpHeaders.SET_COOKIE, clear)
                    .body(Map.of(
                        "success", true,
                        "token", token,
                        "mustChangePassword", JwtTokenProvider.passwordChangeRequired(user),
                        "user", Map.of(
                            "id", user.getId(),
                            "username", user.getUsername(),
                            "email", Objects.toString(user.getEmail(), ""),
                            "firstName", Objects.toString(user.getFirstName(), ""),
                            "lastName", Objects.toString(user.getLastName(), ""),
                            "roles", user.getRoles().stream()
                                  .map(role -> role.startsWith("ROLE_") ? role : "ROLE_" + role)
                                  .collect(Collectors.toList())
                        ),
                        "message", "OAuth authentication successful."
                    ));
        } catch (Exception e) {
            logger.error("Error processing OAuth callback", e);
            // A failed attempt must not block a genuine retry.
            forget(code);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .header(HttpHeaders.SET_COOKIE, clear)
                    .body(Map.of("error", "Failed to process authentication"));
        }
    }

    @Scheduled(fixedRate = 3600000) // Clean up every hour
    public void cleanupProcessedCodes() {
        once("OAuthCallbackController.cleanupProcessedCodes", 3600L, this::cleanupProcessedCodesNow);
    }

    /** The work itself. Called only by the pod that won the lease. */
    void cleanupProcessedCodesNow() {
        logger.debug("Cleaning up processed OAuth authorization codes cache");
        processedCodes.clear();
    }
}

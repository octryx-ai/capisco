package ai.octryx.capisco.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import io.jsonwebtoken.security.SignatureException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.util.Base64;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.List;
import java.util.ArrayList;
import java.util.stream.Collectors;

import ai.octryx.capisco.user.User;

@Component
public class JwtTokenProvider {

    private static final Logger logger = LoggerFactory.getLogger(JwtTokenProvider.class);

    @Value("${app.jwt.secret}")
    private String jwtSecretString;

    @Value("${app.jwt.expirationMs}")
    private int jwtExpirationMs;

    private SecretKey jwtSecretKey;

    /** Source of the administrator's jwt_expiration; without it (unit tests) app.jwt.expirationMs applies. */
    private ai.octryx.capisco.auth.service.AuthSettingsService authSettings;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setAuthSettings(ai.octryx.capisco.auth.service.AuthSettingsService authSettings) {
        this.authSettings = authSettings;
    }

    /** Token lifetime: the jwt_expiration setting (minutes), else app.jwt.expirationMs. */
    long lifetimeMs() {
        if (authSettings != null) {
            try {
                return authSettings.jwtExpirationMinutes() * 60_000L;
            } catch (RuntimeException e) {
                logger.warn("jwt_expiration could not be read, using app.jwt.expirationMs: {}", e.getMessage());
            }
        }
        return jwtExpirationMs;
    }

    /** Spelled out on purpose: this message is all anyone sees when a deployment fails. */
    static final String MISSING =
            "app.jwt.secret is not set. The application will not start without a JWT key. "
            + "Set the environment variable JWT_SECRET to a Base64-encoded key "
            + "of at least 64 bytes, generated for instance with: openssl rand -base64 64. "
            + "All instances have to use the same value, otherwise tokens are invalid after "
            + "every restart, or on every second pod. "
            + "Locally the value can also go into backend/.env (KEY=value, not in the repository).";

    /** Builds the key; without a usable secret the application does not start (no random fallback key). */
    @jakarta.annotation.PostConstruct
    void init() {
        if (jwtSecretString == null || jwtSecretString.isBlank()) {
            throw new IllegalStateException(MISSING);
        }
        byte[] keyBytes;
        try {
            keyBytes = Base64.getDecoder().decode(jwtSecretString.trim());
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException(
                    "app.jwt.secret is not valid Base64. " + MISSING, e);
        }
        // HS512 needs at least 512 bits; Keys.hmacShaKeyFor would fail with a less helpful message.
        if (keyBytes.length < 64) {
            throw new IllegalStateException(
                    "app.jwt.secret is too short (" + keyBytes.length + " bytes, 64 are needed). " + MISSING);
        }
        this.jwtSecretKey = Keys.hmacShaKeyFor(keyBytes);
        logger.info("JWT Token provider initialized with configured HS512 secret (Base64).");
    }

    public String generateToken(Authentication authentication) {
        return generateToken(authentication, null);
    }

    /** A token for an authenticated principal; a non-blank tenantId becomes the "tenant" claim. */
    public String generateToken(Authentication authentication, String tenantId) {
        return generateToken(authentication, tenantId, false);
    }

    /** Claim set while the user still has to change the password (see PasswordChangeGate). */
    public static final String PASSWORD_CHANGE_CLAIM = "pwc";

    /** With {@code passwordChangeRequired} the token opens nothing but the password change. */
    public String generateToken(Authentication authentication, String tenantId, boolean passwordChangeRequired) {
        return generateToken(authentication, tenantId, passwordChangeRequired, null);
    }

    /**
     * Claim with the user's session stamp: a token is accepted only while it equals the user's current one.
     * Password changes, deactivation or deletion therefore end it at once; a token without the claim is refused.
     */
    public static final String SESSION_CLAIM = "sv";

    /** The token for a session of {@code user}: tenant marker and session stamp from the user. */
    public String generateSessionToken(Authentication authentication, User user, boolean passwordChangeRequired) {
        return generateToken(authentication, user.getTenantMarker(), passwordChangeRequired, user.sessionStamp());
    }

    String generateToken(Authentication authentication, String tenantId, boolean passwordChangeRequired, String sessionStamp) {
        UserDetails userPrincipal = (UserDetails) authentication.getPrincipal();

        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + lifetimeMs());

        List<String> roles = authentication.getAuthorities().stream()
                .map(authority -> authority.getAuthority())
                .collect(Collectors.toList());

        logger.debug("Adding roles to JWT token: {}", roles);

        JwtBuilder builder = Jwts.builder()
                .setSubject(userPrincipal.getUsername())
                .claim("roles", roles)
                .setIssuedAt(new Date())
                .setExpiration(expiryDate);

        if (tenantId != null && !tenantId.isBlank()) {
            builder.claim("tenant", tenantId.trim());
        }
        if (passwordChangeRequired) {
            builder.claim(PASSWORD_CHANGE_CLAIM, true);
        }
        if (sessionStamp != null) {
            builder.claim(SESSION_CLAIM, sessionStamp);
        }

        return builder
                .signWith(jwtSecretKey, SignatureAlgorithm.HS512)
                .compact();
    }

    public String getUsernameFromJWT(String token) {
        Claims claims = Jwts.parser()
                .setSigningKey(jwtSecretKey)
                .build()
                .parseClaimsJws(token)
                .getBody();

        return claims.getSubject();
    }

    public boolean validateToken(String authToken) {
        try {
            logger.debug("Validating token: {}", authToken.substring(0, Math.min(10, authToken.length())) + "...");
            Jwts.parser()
                .setSigningKey(jwtSecretKey)
                .build()
                .parseClaimsJws(authToken);
            logger.debug("Token validation successful");
            return true;
        } catch (SignatureException ex) {
            logger.error("Invalid JWT signature: {}", ex.getMessage());
        } catch (MalformedJwtException ex) {
            logger.error("Invalid JWT token: {}", ex.getMessage());
        } catch (ExpiredJwtException ex) {
            logger.error("Expired JWT token: {}", ex.getMessage());
        } catch (UnsupportedJwtException ex) {
            logger.error("Unsupported JWT token: {}", ex.getMessage());
        } catch (IllegalArgumentException ex) {
            logger.error("JWT claims string is empty: {}", ex.getMessage());
        }
        return false;
    }

    /** Whether a token for {@code user} opens only the password change: a local account with an admin-known password. */
    public static boolean passwordChangeRequired(User user) {
        return user.isMustChangePassword() && user.getLoginProvider() == null;
    }

    /** A token for the OAuth login, with the same claims as a session token of the password login. */
    public String generateTokenForUser(User user) {
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + lifetimeMs());

        List<String> securityRoles = user.getRoles().stream()
            .map(role -> role.startsWith("ROLE_") ? role : "ROLE_" + role)
            .collect(Collectors.toList());

        JwtBuilder builder = Jwts.builder()
            .setSubject(user.getUsername())
            .claim("id", user.getId())
            .claim("roles", securityRoles)
            .claim(SESSION_CLAIM, user.sessionStamp())
            .setIssuedAt(new Date())
            .setExpiration(expiryDate);
        if (passwordChangeRequired(user)) {
            builder.claim(PASSWORD_CHANGE_CLAIM, true);
        }

        // The tenant marker labels what the user does (audit, approvals, events); it grants no sight of data.
        if (user.getTenantMarker() != null && !user.getTenantMarker().isBlank()) {
            builder.claim("tenant", user.getTenantMarker().trim());
        }

        return builder
            .signWith(jwtSecretKey, SignatureAlgorithm.HS512)
            .compact();
    }

    public Long getUserIdFromJWT(String token) {
        Claims claims = extractAllClaims(token);
        return claims.get("id", Long.class);
    }

    @SuppressWarnings("unchecked")
    public List<String> getRolesFromJWT(String token) {
        Claims claims = extractAllClaims(token);

        List<String> roles = new ArrayList<>();

        try {
            roles = (List<String>) claims.get("roles", List.class);

            if (roles == null) {
                roles = new ArrayList<>();
            }

            roles = roles.stream()
                .map(role -> role.startsWith("ROLE_") ? role : "ROLE_" + role)
                .collect(Collectors.toList());

            logger.debug("Extracted roles from token: {}", roles);

        } catch (Exception e) {
            logger.error("Error extracting roles from JWT", e);
        }

        return roles;
    }

    /** The "tenant" claim, or null when it is missing or the token cannot be parsed. */
    public String getTenantFromJWT(String token) {
        try {
            Claims claims = extractAllClaims(token);
            return claims.get("tenant", String.class);
        } catch (Exception e) {
            logger.debug("Could not extract tenant claim from JWT: {}", e.getMessage());
            return null;
        }
    }

    /** The session stamp the token was issued with, or null (never accepted). */
    public String getSessionStampFromJWT(String token) {
        try {
            return extractAllClaims(token).get(SESSION_CLAIM, String.class);
        } catch (Exception e) {
            return null;
        }
    }

    /** True when the token was issued while a password change was required. */
    public boolean isPasswordChangeRequired(String token) {
        try {
            return Boolean.TRUE.equals(extractAllClaims(token).get(PASSWORD_CHANGE_CLAIM, Boolean.class));
        } catch (Exception e) {
            // Unreadable tokens are rejected by validateToken; never open a gate here.
            return true;
        }
    }

    private Claims extractAllClaims(String token) {
        return Jwts.parser()
                .setSigningKey(jwtSecretKey)
                .build()
                .parseClaimsJws(token)
                .getBody();
    }
}

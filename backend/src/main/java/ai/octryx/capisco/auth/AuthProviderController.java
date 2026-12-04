package ai.octryx.capisco.auth;

import ai.octryx.capisco.audit.annotation.LogAccess;
import ai.octryx.capisco.auth.data.AuthSetting;
import ai.octryx.capisco.auth.data.OAuthProvider;
import ai.octryx.capisco.auth.service.AuthSettingsService;
import ai.octryx.capisco.auth.service.OAuthProviderService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Admin endpoints for the authentication settings and OAuth providers, plus the public provider list. */
@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = {"http://localhost:3000", "http://127.0.0.1:3000"})
public class AuthProviderController {
    private static final Logger logger = LoggerFactory.getLogger(AuthProviderController.class);

    @Autowired
    AuthSettingsService authSettingsService;

    @Autowired
    OAuthProviderService oAuthProviderService;

    @Autowired(required = false)
    ai.octryx.capisco.auth.trusted.TrustedHeaderSettings trustedHeaderSettings;

    @GetMapping("/settings")
    @PreAuthorize("hasRole('ADMIN')")
    @LogAccess(action = "VIEW_AUTH_SETTINGS", details = "Admin viewed authentication settings")
    public ResponseEntity<List<AuthSetting>> getAuthSettings() {
        return ResponseEntity.ok(authSettingsService.getAllSettings());
    }

    @PostMapping("/settings")
    @PreAuthorize("hasRole('ADMIN')")
    @LogAccess(action = "UPDATE_AUTH_SETTINGS", details = "Admin updated authentication settings")
    public ResponseEntity<?> updateAuthSettings(@RequestBody List<AuthSetting> settings) {
        String lockout = lockoutRisk(settings);
        if (lockout != null) {
            return ResponseEntity.badRequest().body(Map.of("message", lockout));
        }
        try {
            List<AuthSetting> updatedSettings = authSettingsService.saveSettings(settings);
            logger.info("Auth settings updated by admin");
            return ResponseEntity.ok(updatedSettings);
        } catch (AuthSettingsService.InvalidSettingException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            logger.error("Error updating auth settings", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Error updating authentication settings"));
        }
    }

    /**
     * Why the settings would lock everybody out, or null: switching off the password login needs a working
     * alternative (an enabled OIDC provider with oauth_enabled, or the sign-in proxy).
     */
    String lockoutRisk(List<AuthSetting> settings) {
        String local = valueIn(settings, AuthSettingsService.LOCAL_AUTH_ENABLED);
        if (!"false".equals(local) || (trustedHeaderSettings != null && trustedHeaderSettings.enabled())) {
            return null;
        }
        String oauth = valueIn(settings, AuthSettingsService.OAUTH_ENABLED);
        boolean oauthOn = oauth != null ? "true".equals(oauth) : authSettingsService.oauthEnabled();
        boolean provider = oAuthProviderService.findEnabledProviders().stream()
                .anyMatch(p -> p.getIssuerUri() != null && !p.getIssuerUri().isBlank());
        return oauthOn && provider ? null
                : "The password login can only be switched off while single sign-on is on with an enabled provider.";
    }

    private static String valueIn(List<AuthSetting> settings, String key) {
        return settings.stream().filter(s -> key.equals(s.getKey())).map(AuthSetting::getValue).findFirst().orElse(null);
    }

    @GetMapping("/providers")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<OAuthProvider>> getOAuthProviders() {
        return ResponseEntity.ok(oAuthProviderService.findAll());
    }

    @PostMapping("/providers")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> createOAuthProvider(@RequestBody OAuthProvider provider) {
        try {
            OAuthProvider savedProvider = oAuthProviderService.save(provider);
            logger.info("New OAuth provider created: {}", savedProvider.getName());
            return ResponseEntity.status(HttpStatus.CREATED).body(savedProvider);
        } catch (Exception e) {
            logger.error("Error creating OAuth provider", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Error creating OAuth provider: " + e.getMessage()));
        }
    }

    @PutMapping("/providers/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateOAuthProvider(@PathVariable Long id, @RequestBody OAuthProvider provider) {
        try {
            if (!oAuthProviderService.findById(id).isPresent()) {
                return ResponseEntity.notFound().build();
            }
            provider.setId(id);
            OAuthProvider updatedProvider = oAuthProviderService.save(provider);
            logger.info("OAuth provider updated: {}", updatedProvider.getName());
            return ResponseEntity.ok(updatedProvider);
        } catch (Exception e) {
            logger.error("Error updating OAuth provider", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Error updating OAuth provider: " + e.getMessage()));
        }
    }

    @DeleteMapping("/providers/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> deleteOAuthProvider(@PathVariable Long id) {
        try {
            if (!oAuthProviderService.findById(id).isPresent()) {
                return ResponseEntity.notFound().build();
            }
            oAuthProviderService.delete(id);
            logger.info("OAuth provider deleted: ID {}", id);
            return ResponseEntity.ok(Map.of("message", "Provider deleted successfully"));
        } catch (Exception e) {
            logger.error("Error deleting OAuth provider", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Error deleting OAuth provider: " + e.getMessage()));
        }
    }

    @PostMapping("/providers/{id}/test")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> testOAuthProvider(@PathVariable Long id) {
        try {
            return oAuthProviderService.findById(id)
                    .map(provider -> {
                        boolean valid = provider.getClientId() != null && !provider.getClientId().isEmpty()
                                && provider.getAuthorizationUri() != null && !provider.getAuthorizationUri().isEmpty()
                                && provider.getTokenUri() != null && !provider.getTokenUri().isEmpty();

                        if (valid) {
                            return ResponseEntity.ok(Map.of(
                                    "success", true,
                                    "message", "Provider configuration appears valid."
                            ));
                        } else {
                            return ResponseEntity.ok(Map.of(
                                    "success", false,
                                    "message", "Provider configuration incomplete. Please check required fields."
                            ));
                        }
                    })
                    .orElse(ResponseEntity.notFound().build());
        } catch (Exception e) {
            logger.error("Error testing OAuth provider", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of(
                            "success", false,
                            "message", "Error testing provider: " + e.getMessage()
                    ));
        }
    }

    // Public on purpose - listed in security/PublicEndpoints: only what a login button needs.
    @PreAuthorize("permitAll()")
    @GetMapping("/public/providers")
    public ResponseEntity<List<Map<String, Object>>> getPublicOAuthProviders() {
        if (!authSettingsService.oauthEnabled()) {
            return ResponseEntity.ok(List.of());
        }
        try {
            List<Map<String, Object>> buttons = oAuthProviderService.findEnabledProviders().stream()
                    .map(p -> {
                        Map<String, Object> b = new java.util.LinkedHashMap<>();
                        b.put("id", p.getId());
                        b.put("name", p.getName());
                        b.put("type", p.getType());
                        b.put("icon", p.getIcon());
                        return b;
                    })
                    .toList();
            return ResponseEntity.ok(buttons);
        } catch (Exception e) {
            logger.error("Error fetching public OAuth providers", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(List.of());
        }
    }
}

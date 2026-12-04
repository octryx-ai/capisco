package ai.octryx.capisco.auth.service;

import ai.octryx.capisco.auth.data.OAuthProvider;
import ai.octryx.capisco.auth.data.OAuthProviderRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import jakarta.annotation.PostConstruct;

import java.util.List;
import java.util.Optional;

@Service
public class OAuthProviderService {

    private final OAuthProviderRepository repository;

    // Define ProviderType enum constants
    public enum ProviderType {
        GOOGLE("Google", "G"),
        MICROSOFT("Microsoft", "Ms"),
        KEYCLOAK("Keycloak", "Kc"),
        JWT("JWT", "Jwt"),
        CUSTOM("Custom", "Cu");

        private final String displayName;
        private final String iconCode; // Simple text icon code

        ProviderType(String displayName, String iconCode) {
            this.displayName = displayName;
            this.iconCode = iconCode;
        }

        public String getDisplayName() { return displayName; }
        public String getIconCode() { return iconCode; }
    }

    @Autowired
    public OAuthProviderService(OAuthProviderRepository repository) {
        this.repository = repository;
    }

    @PostConstruct
    @Transactional
    public void initializeDefaultProviders() {
        // Initialize default providers if none exist
        if (repository.count() == 0) {
            // OpenID Connect presets only: a plain OAuth 2 provider (GitHub) has no ID token to verify.
            createDefaultProvider(ProviderType.GOOGLE);
        }
    }

    private void createDefaultProvider(ProviderType type) {
        // Check if provider of this type already exists
        if (!repository.findByTypeIgnoreCase(type.name()).isPresent()) {
            OAuthProvider provider = new OAuthProvider();
            provider.setName(type.getDisplayName());
            provider.setType(type.name());
            provider.setIcon(type.getIconCode());
            provider.setEnabled(false); // Disabled by default

            // Set default URIs and scopes based on type
            switch (type) {
                case GOOGLE:
                    provider.addScope("openid");
                    provider.addScope("email");
                    provider.addScope("profile");
                    provider.setAuthorizationUri("https://accounts.google.com/o/oauth2/v2/auth");
                    provider.setTokenUri("https://oauth2.googleapis.com/token");
                    provider.setUserInfoUri("https://openidconnect.googleapis.com/v1/userinfo");
                    provider.setJwkSetUri("https://www.googleapis.com/oauth2/v3/certs");
                    provider.setIssuerUri("https://accounts.google.com");
                    provider.setRedirectUri("{baseUrl}/login/oauth2/code/google");
                    break;
                // Add cases for MICROSOFT, KEYCLOAK, JWT, CUSTOM if needed
                default:
                    provider.setRedirectUri("{baseUrl}/login/oauth2/code/" + type.name().toLowerCase());
                    break;
            }
            repository.save(provider);
        }
    }

    @Transactional(readOnly = true)
    public List<OAuthProvider> findAll() {
        return repository.findAll();
    }

    @Transactional(readOnly = true)
    public Optional<OAuthProvider> findById(Long id) {
        return repository.findById(id);
    }

    @Transactional(readOnly = true)
    public List<OAuthProvider> findEnabledProviders() {
        return repository.findByEnabledTrue();
    }

    /** Saves the provider; an empty client secret keeps the stored one (the form never receives it). */
    @Transactional
    public OAuthProvider save(OAuthProvider provider) {
        if ((provider.getClientSecret() == null || provider.getClientSecret().isBlank()) && provider.getId() != null) {
            repository.findById(provider.getId()).ifPresent(stored -> provider.setClientSecret(stored.getClientSecret()));
        }
        return repository.save(provider);
    }

    @Transactional
    public void delete(Long id) {
        if (!repository.existsById(id)) {
            return;
        }
        repository.deleteById(id);
    }
}

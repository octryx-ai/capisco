package ai.octryx.capisco.auth.data;

import ai.octryx.capisco.util.EncryptDecryptConverter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.HashSet;
import java.util.Set;

/**
 * An OpenID Connect provider. Every sign-in needs an ID token signed by a key of jwkSetUri and issued by issuerUri;
 * accounts are created automatically only for verified e-mail addresses of allowedEmailDomains.
 */
@Entity
@Table(name = "oauth_providers")
public class OAuthProvider {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotNull
    @Size(max = 100)
    private String name;

    @NotNull
    @Size(max = 50)
    private String type;

    @Size(max = 20)
    private String icon;

    private boolean enabled = false;

    @Size(max = 255)
    private String clientId;

    /** Encrypted at rest; never sent to a browser (write-only), see {@link #isClientSecretSet()}. */
    @Convert(converter = EncryptDecryptConverter.class)
    @Column(length = 1024)
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private String clientSecret;

    @Size(max = 255)
    private String authorizationUri;

    @Size(max = 255)
    private String tokenUri;

    @Size(max = 255)
    private String userInfoUri;

    @Size(max = 255)
    private String jwkSetUri;

    @Size(max = 255)
    private String redirectUri;

    /** The exact "iss" every ID token of this provider must carry. */
    @Size(max = 255)
    private String issuerUri;

    /** Column of the former on/off switch, kept for existing schemas: signatures are always verified. */
    @JsonIgnore
    @Column(name = "verify_signature")
    private boolean verifySignature = true;

    @Size(max = 100)
    private String usernameClaim;

    @ElementCollection
    @CollectionTable(name = "oauth_provider_scopes", joinColumns = @JoinColumn(name = "provider_id"))
    @Column(name = "scope")
    private Set<String> scopes = new HashSet<>();

    /**
     * E-mail domains whose verified addresses may get an account at the first sign-in. Empty: nobody is
     * provisioned automatically, only accounts already linked to this provider sign in.
     */
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "oauth_provider_email_domains", joinColumns = @JoinColumn(name = "provider_id"))
    @Column(name = "domain")
    private Set<String> allowedEmailDomains = new HashSet<>();

    // Getters and Setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public String getIcon() {
        return icon;
    }

    public void setIcon(String icon) {
        this.icon = icon;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getClientId() {
        return clientId;
    }

    public void setClientId(String clientId) {
        this.clientId = clientId;
    }

    public String getClientSecret() {
        return clientSecret;
    }

    public void setClientSecret(String clientSecret) {
        this.clientSecret = clientSecret;
    }

    public String getAuthorizationUri() {
        return authorizationUri;
    }

    public void setAuthorizationUri(String authorizationUri) {
        this.authorizationUri = authorizationUri;
    }

    public String getTokenUri() {
        return tokenUri;
    }

    public void setTokenUri(String tokenUri) {
        this.tokenUri = tokenUri;
    }

    public String getUserInfoUri() {
        return userInfoUri;
    }

    public void setUserInfoUri(String userInfoUri) {
        this.userInfoUri = userInfoUri;
    }

    public String getJwkSetUri() {
        return jwkSetUri;
    }

    public void setJwkSetUri(String jwkSetUri) {
        this.jwkSetUri = jwkSetUri;
    }

    public String getRedirectUri() {
        return redirectUri;
    }

    public void setRedirectUri(String redirectUri) {
        this.redirectUri = redirectUri;
    }

    public String getIssuerUri() {
        return issuerUri;
    }

    public void setIssuerUri(String issuerUri) {
        this.issuerUri = issuerUri;
    }

    /** Whether a client secret is stored - the only thing about it a browser learns. */
    @JsonProperty(value = "clientSecretSet", access = JsonProperty.Access.READ_ONLY)
    public boolean isClientSecretSet() {
        return clientSecret != null && !clientSecret.isBlank();
    }

    public String getUsernameClaim() {
        return usernameClaim;
    }

    public void setUsernameClaim(String usernameClaim) {
        this.usernameClaim = usernameClaim;
    }

    public Set<String> getScopes() {
        return scopes;
    }

    public void setScopes(Set<String> scopes) {
        this.scopes = scopes;
    }

    public void addScope(String scope) {
        if (this.scopes == null) {
            this.scopes = new HashSet<>();
        }
        this.scopes.add(scope);
    }

    public Set<String> getAllowedEmailDomains() {
        return allowedEmailDomains;
    }

    public void setAllowedEmailDomains(Set<String> allowedEmailDomains) {
        this.allowedEmailDomains = allowedEmailDomains == null ? new HashSet<>() : allowedEmailDomains;
    }
}

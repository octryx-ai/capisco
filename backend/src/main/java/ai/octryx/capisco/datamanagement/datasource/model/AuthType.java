package ai.octryx.capisco.datamanagement.datasource.model;

/**
 * Enumeration for different authentication types supported for external API data sources. This enum
 * defines the various authentication methods that can be used when connecting to external API-based
 * data sources.
 */
public enum AuthType {
    
    /**
     * API Key authentication - most common for REST APIs.
     * Typically sent as a header: X-API-Key: {apiKey}
     * Uses: apiKey field
     */
    API_KEY,
    
    /**
     * Bearer Token authentication (JWT tokens, OAuth access tokens).
     * Sent as: Authorization: Bearer {token}
     * Uses: apiKey field (stores the token)
     */
    BEARER_TOKEN,
    
    /**
     * OAuth2 authentication with client credentials flow.
     * Requires: client_id and client_secret
     * Uses: apiKey (client_id) and apiSecret (client_secret)
     */
    OAUTH2,
    
    /**
     * Basic HTTP authentication with username and password.
     * Sent as: Authorization: Basic {base64(username:password)}
     * Uses: username and password fields (reuses existing database fields)
     */
    BASIC_AUTH
}
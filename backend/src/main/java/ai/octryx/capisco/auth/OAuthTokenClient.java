package ai.octryx.capisco.auth;

import ai.octryx.capisco.auth.data.OAuthProvider;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestTemplate;

import java.util.Base64;
import java.util.HashMap;
import java.util.Map;

/** Exchanges an authorization code for tokens and reads the user's claims from them. */
class OAuthTokenClient {

    // Logs under the controller's name, which the deployment configures.
    private static final Logger logger = LoggerFactory.getLogger(OAuthCallbackController.class);
    private final ObjectMapper objectMapper;

    OAuthTokenClient(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    Map<String, Object> exchangeCodeForToken(String code, OAuthProvider provider, String overrideRedirectUri,
                                                     String codeVerifier) {
        logger.debug("Exchanging code for token with provider: {}", provider.getName());

        RestTemplate restTemplate = new RestTemplate();
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);

        if (provider.getClientId() != null && provider.getClientSecret() != null) {
            headers.setBasicAuth(provider.getClientId(), provider.getClientSecret());
        }

        MultiValueMap<String, String> formData = new LinkedMultiValueMap<>();
        formData.add("grant_type", "authorization_code");
        formData.add("code", code);
        if (codeVerifier != null) {
            formData.add("code_verifier", codeVerifier);
        }

        // The redirect URI exactly as the authorization request sent it.
        String redirectUri = overrideRedirectUri != null ? overrideRedirectUri : provider.getRedirectUri();
        if (redirectUri != null) {
            logger.debug("Using redirect_uri for token exchange: {}", redirectUri);
            formData.add("redirect_uri", redirectUri);
        }

        // Some providers expect the client credentials in the body.
        if (provider.getClientId() != null) {
            formData.add("client_id", provider.getClientId());
        }

        if (provider.getClientSecret() != null) {
            formData.add("client_secret", provider.getClientSecret());
        }

        HttpEntity<MultiValueMap<String, String>> requestEntity = new HttpEntity<>(formData, headers);

        try {
            logger.debug("Sending token request to: {}", provider.getTokenUri());
            ResponseEntity<Map> response = restTemplate.exchange(
                provider.getTokenUri(),
                HttpMethod.POST,
                requestEntity,
                Map.class
            );

            logger.info("Received token response with status: {}", response.getStatusCode());

            @SuppressWarnings("unchecked")
            Map<String, Object> tokenResponse = response.getBody();
            return tokenResponse != null ? tokenResponse : new HashMap<>();

        } catch (Exception e) {
            logger.error("Failed to exchange code for token", e);
            throw e;
        }
    }

    /** Which parts the token response had - never their content, which is a credential or personal data. */
    void logTokenDetails(Map<String, Object> tokenResponse, OAuthProvider provider) {
        logger.debug("Token response of '{}' has fields {}", provider.getName(), tokenResponse.keySet());
    }

    /** Claims that may come from the access token: group and role names only, never identity claims. */
    static final java.util.List<String> ACCESS_TOKEN_CLAIMS = java.util.List.of("groups", "roles", "realm_access", "resource_access");

    /**
     * The verified ID token claims, plus group and role claims of a JWT access token that the ID token lacks.
     * The access token came in the same TLS response from the token endpoint; it never supplies sub, email or iss.
     */
    @SuppressWarnings("unchecked")
    Map<String, Object> extractClaims(Map<String, Object> tokenResponse, Map<String, Object> verifiedIdClaims) {
        Map<String, Object> combined = new HashMap<>(verifiedIdClaims);
        Object accessToken = tokenResponse.get("access_token");
        if (accessToken instanceof String at && at.split("\\.").length == 3) {
            try {
                String payloadJson = new String(Base64.getUrlDecoder().decode(at.split("\\.")[1]));
                Map<String, Object> accessClaims = objectMapper.readValue(payloadJson, Map.class);
                for (String key : ACCESS_TOKEN_CLAIMS) {
                    if (!combined.containsKey(key) && accessClaims.containsKey(key)) {
                        combined.put(key, accessClaims.get(key));
                    }
                }
            } catch (Exception e) {
                logger.debug("Access token claims not readable: {}", e.getMessage());
            }
        }
        return combined;
    }
}

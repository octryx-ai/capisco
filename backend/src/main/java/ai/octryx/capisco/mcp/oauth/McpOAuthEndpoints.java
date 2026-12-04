package ai.octryx.capisco.mcp.oauth;

import ai.octryx.capisco.mcp.McpSettings;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The OAuth endpoints an MCP client calls without a browser (MCP port only - McpGate admits nothing else there):
 * protected-resource metadata (RFC 9728), authorization-server metadata (RFC 8414), dynamic registration (RFC 7591),
 * token and revocation. The authorization endpoint itself is the consent page on the public URL.
 */
// Unauthenticated by design (a client calls them before it has a token); McpGate admits them on the MCP port only.
@PreAuthorize("permitAll()")
@RestController
public class McpOAuthEndpoints {

    private final McpSettings settings;
    private final McpOAuthService oauth;

    public McpOAuthEndpoints(McpSettings settings, McpOAuthService oauth) {
        this.settings = settings;
        this.oauth = oauth;
    }

    @GetMapping({McpSettings.RESOURCE_METADATA, McpSettings.RESOURCE_METADATA + "/**"})
    public ResponseEntity<Map<String, Object>> resourceMetadata() {
        return ResponseEntity.ok(Map.of("resource", settings.resource(),
                "authorization_servers", List.of(settings.publicUrl()),
                "scopes_supported", List.of(McpSettings.SCOPE),
                "bearer_methods_supported", List.of("header"),
                "resource_name", "Capisco"));
    }

    @GetMapping({McpSettings.SERVER_METADATA, McpSettings.SERVER_METADATA + "/**"})
    public ResponseEntity<Map<String, Object>> serverMetadata() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("issuer", settings.publicUrl());
        m.put("authorization_endpoint", settings.authorizeUrl());
        m.put("token_endpoint", settings.publicUrl() + McpSettings.TOKEN_PATH);
        m.put("registration_endpoint", settings.publicUrl() + McpSettings.REGISTER_PATH);
        m.put("revocation_endpoint", settings.publicUrl() + McpSettings.REVOKE_PATH);
        m.put("response_types_supported", List.of("code"));
        m.put("grant_types_supported", List.of("authorization_code", "refresh_token"));
        m.put("code_challenge_methods_supported", List.of("S256"));
        m.put("token_endpoint_auth_methods_supported", List.of("none"));
        m.put("scopes_supported", List.of(McpSettings.SCOPE));
        return ResponseEntity.ok(m);
    }

    /** Authorization endpoint (MCP host): parks the request and sends the browser to the consent page on the public URL. */
    @GetMapping(McpSettings.AUTHORIZE_PATH)
    public ResponseEntity<?> authorize(@RequestParam Map<String, String> params) {
        try {
            return ResponseEntity.status(302).location(java.net.URI.create(oauth.park(params))).cacheControl(CacheControl.noStore()).build();
        } catch (McpOAuthService.OAuthError e) {
            // Never redirect to an unverified address: the error is shown here.
            return ResponseEntity.badRequest().contentType(MediaType.TEXT_PLAIN).body("Capisco sign-in refused: " + e.getMessage());
        }
    }

    @PostMapping(value = McpSettings.REGISTER_PATH, consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> register(@RequestBody Map<String, Object> body, jakarta.servlet.http.HttpServletRequest request) {
        try {
            Object uris = body.get("redirect_uris");
            List<String> list = uris instanceof List<?> l ? l.stream().map(String::valueOf).toList() : List.of();
            var client = oauth.register(body.get("client_name") instanceof String s ? s : null, list,
                    ai.octryx.capisco.auth.ClientIp.of(request));
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("client_id", client.clientId());
            out.put("client_id_issued_at", java.time.Instant.now().getEpochSecond());
            out.put("client_name", client.name());
            out.put("redirect_uris", client.redirectUris());
            out.put("grant_types", List.of("authorization_code", "refresh_token"));
            out.put("response_types", List.of("code"));
            out.put("token_endpoint_auth_method", "none");
            return ResponseEntity.status(201).cacheControl(CacheControl.noStore()).body(out);
        } catch (McpOAuthService.OAuthError e) {
            return error(e);
        }
    }

    @PostMapping(value = McpSettings.TOKEN_PATH, consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE)
    public ResponseEntity<?> token(@RequestParam Map<String, String> form) {
        try {
            McpOAuthService.Tokens t = switch (String.valueOf(form.get("grant_type"))) {
                case "authorization_code" -> oauth.exchangeCode(form.get("client_id"), form.get("code"), form.get("redirect_uri"),
                        form.get("code_verifier"), form.get("resource"));
                case "refresh_token" -> oauth.refresh(form.get("client_id"), form.get("refresh_token"));
                default -> throw new McpOAuthService.OAuthError("unsupported_grant_type", "authorization_code or refresh_token");
            };
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Pragma", "no-cache")
                    .body(Map.of("access_token", t.accessToken(), "token_type", "Bearer", "expires_in", t.expiresIn(),
                            "refresh_token", t.refreshToken(), "scope", McpSettings.SCOPE));
        } catch (McpOAuthService.OAuthError e) {
            return error(e);
        }
    }

    @PostMapping(value = McpSettings.REVOKE_PATH, consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE)
    public ResponseEntity<?> revoke(@RequestParam Map<String, String> form) {
        oauth.revoke(form.get("token"));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).build();
    }

    private static ResponseEntity<?> error(McpOAuthService.OAuthError e) {
        int status = switch (e.error) {
            case "invalid_client" -> 401;
            case McpOAuthService.TOO_MANY_REQUESTS -> 429;
            case McpOAuthService.REGISTRATION_CLOSED -> 403;
            default -> 400;
        };
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore())
                .body(Map.of("error", e.error, "error_description", e.getMessage()));
    }
}

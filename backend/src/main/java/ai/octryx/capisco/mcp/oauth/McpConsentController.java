package ai.octryx.capisco.mcp.oauth;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * The browser part of the MCP sign-in, under the public URL: the consent page asks here whether a request is valid and
 * sends the decision; the profile lists and ends the user's MCP access.
 */
@RestController
@RequestMapping("/api/oauth")
public class McpConsentController {

    private final McpOAuthService oauth;
    private final McpOAuthStore store;

    public McpConsentController(McpOAuthService oauth, McpOAuthStore store) {
        this.oauth = oauth;
        this.store = store;
    }

    private static Authentication me() {
        return SecurityContextHolder.getContext().getAuthentication();
    }

    private static boolean admin(Authentication a) {
        return a != null && a.getAuthorities().stream().anyMatch(x -> "ROLE_ADMIN".equals(x.getAuthority()));
    }

    /** The request behind a parked id (r), or the parameters as given (older clients). */
    private Map<String, String> request(Map<String, String> q) {
        String r = q.get("r");
        if (r == null || r.isBlank()) return q;
        return oauth.parked(r).orElseThrow(() -> new McpOAuthService.OAuthError("invalid_request",
                "This sign-in request has expired. Start the sign-in again in your MCP client."));
    }

    @GetMapping("/authorize/check")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> check(@RequestParam Map<String, String> query) {
        try {
            Map<String, String> q = request(query);
            var c = oauth.check(q.get("client_id"), q.get("redirect_uri"), q.get("response_type"), q.get("code_challenge"),
                    q.get("code_challenge_method"), q.get("resource"), me().getName(), admin(me()));
            return ResponseEntity.ok(Map.of("clientName", c.clientName(), "redirectHost", c.redirectHost(), "user", c.username(),
                    "instance", c.instance()));
        } catch (McpOAuthService.OAuthError e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.error, "error_description", e.getMessage()));
        }
    }

    @PostMapping("/authorize/decision")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> decide(@RequestBody Map<String, String> body) {
        try {
            Map<String, String> q = request(body);
            boolean approve = "true".equals(body.get("approve"));
            // Checked again: nothing the page sends is trusted.
            oauth.check(q.get("client_id"), q.get("redirect_uri"), q.get("response_type"), q.get("code_challenge"),
                    q.get("code_challenge_method"), q.get("resource"), me().getName(), admin(me()));
            String redirect = approve
                    ? oauth.approve(q.get("client_id"), q.get("redirect_uri"), q.get("code_challenge"), q.get("resource"),
                            q.get("state"), me().getName())
                    : oauth.deny(q.get("redirect_uri"), q.get("state"));
            oauth.unpark(body.get("r"));
            return ResponseEntity.ok(Map.of("redirect", redirect));
        } catch (McpOAuthService.OAuthError e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.error, "error_description", e.getMessage()));
        }
    }

    @GetMapping("/grants")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> grants() {
        return ResponseEntity.ok(store.grants(me().getName()));
    }

    @DeleteMapping("/grants/{familyId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> end(@PathVariable String familyId) {
        if (!store.familyOf(familyId, me().getName())) return ResponseEntity.notFound().build();
        store.revokeFamily(familyId);
        return ResponseEntity.noContent().build();
    }
}

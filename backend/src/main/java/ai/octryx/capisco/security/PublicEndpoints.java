package ai.octryx.capisco.security;

import ai.octryx.capisco.ui.BasePath;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.util.matcher.RequestMatcher;

import java.util.List;

public final class PublicEndpoints {

    /** One anonymous entry: the HTTP method, the path pattern below the base path, and why. */
    public record Entry(HttpMethod method, String pattern, String reason) {
    }

    public static final List<Entry> ALL = List.of(
            // Kubernetes startup/readiness/liveness probes - status only
            // (management.endpoint.health.show-details/show-components: never).
            new Entry(HttpMethod.GET, "/actuator/health", "startup probe; status only"),
            new Entry(HttpMethod.GET, "/actuator/health/liveness", "liveness probe; status only"),
            new Entry(HttpMethod.GET, "/actuator/health/readiness", "readiness probe; status only"),

            // Signing in cannot itself require being signed in.
            new Entry(HttpMethod.POST, "/api/auth/login", "password login; 403 while local login is disabled"),
            new Entry(HttpMethod.POST, "/api/auth/trusted-session",
                    "sign-in proxy session; identity from the sign-in proxy headers, 401 without them"),
            new Entry(HttpMethod.GET, "/api/auth/public/login-options", "which sign-in the login page offers (two flags)"),
            new Entry(HttpMethod.GET, "/api/auth/public/providers", "OAuth buttons on the login page; client secrets stripped"),
            new Entry(HttpMethod.POST, "/api/auth/prepare-oauth-login/*", "OAuth login start (server-side state + PKCE)"),
            new Entry(HttpMethod.GET, "/oauth2/authorize", "OAuth provider callback (state bound to the browser by cookie)"),

            // Own credentials, checked behind this line.
            // MCP OAuth for a client without a browser; McpGate answers 404 outside the MCP port.
            new Entry(HttpMethod.GET, "/.well-known/oauth-protected-resource/**", "MCP OAuth discovery (RFC 9728)"),
            new Entry(HttpMethod.GET, "/.well-known/oauth-authorization-server/**", "MCP OAuth discovery (RFC 8414)"),
            new Entry(HttpMethod.GET, "/oauth/authorize", "MCP OAuth: redirects to the signed-in consent page"),
            new Entry(HttpMethod.POST, "/oauth/register", "MCP OAuth dynamic client registration"),
            new Entry(HttpMethod.POST, "/oauth/token", "MCP OAuth token (code/refresh, PKCE)"),
            new Entry(HttpMethod.POST, "/oauth/revoke", "MCP OAuth revocation"),

            // Code, no data: a script tag sends no bearer.
            new Entry(HttpMethod.GET, "/module-ui/**", "module UI bundles"),

            // A link sends no bearer; the signed token from POST /api/blobs/{id}/link (minutes, one file) is the credential.
            new Entry(HttpMethod.GET, "/api/blobs/download", "attachment download with a short signed token")
    );


    public static final RequestMatcher USER_INTERFACE = request ->
            ("GET".equals(request.getMethod()) || "HEAD".equals(request.getMethod()))
                    && !BasePath.isBackendPath(request.getRequestURI().substring(request.getContextPath().length()));

    private PublicEndpoints() {
    }
}

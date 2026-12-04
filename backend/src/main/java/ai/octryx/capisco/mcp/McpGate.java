package ai.octryx.capisco.mcp;

import ai.octryx.capisco.mcp.oauth.McpOAuthService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Collections;
import java.util.Locale;

/**
 * The boundary between the main port and the MCP port: neither side accepts the other side's credentials or paths.
 * Proxy identity headers are refused on the MCP port; registered before every other authentication filter.
 */
public class McpGate extends OncePerRequestFilter {

    private final McpSettings settings;
    private final McpOAuthService oauth;

    public McpGate(McpSettings settings, McpOAuthService oauth) {
        this.settings = settings;
        this.oauth = oauth;
    }

    static boolean mcpOnly(String path) {
        return path.equals(McpSettings.MCP_PATH) || path.equals(McpSettings.AUTHORIZE_PATH) || path.startsWith(McpSettings.RESOURCE_METADATA)
                || path.startsWith(McpSettings.SERVER_METADATA) || McpSettings.PUBLIC_PATHS.contains(path);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        String authorization = request.getHeader("Authorization");
        boolean mcpToken = authorization != null && (authorization.startsWith("Bearer " + McpSettings.ACCESS_PREFIX)
                || authorization.startsWith("Bearer " + McpSettings.REFRESH_PREFIX));
        if (!settings.enabled() || request.getLocalPort() != settings.port()) {
            if (mcpOnly(path)) {
                response.sendError(HttpServletResponse.SC_NOT_FOUND);
                return;
            }
            if (mcpToken) {
                response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "MCP tokens are not valid here");
                return;
            }
            chain.doFilter(request, response);
            return;
        }

        // ---- MCP port from here on
        for (String name : Collections.list(request.getHeaderNames())) {
            if (name.toLowerCase(Locale.ROOT).startsWith("x-remote-")) {
                response.sendError(HttpServletResponse.SC_BAD_REQUEST, "Sign-in proxy identity headers are refused on this port");
                return;
            }
        }
        String method = request.getMethod();
        if (path.startsWith(McpSettings.RESOURCE_METADATA) || path.startsWith(McpSettings.SERVER_METADATA)) {
            if (!"GET".equals(method)) { response.sendError(HttpServletResponse.SC_METHOD_NOT_ALLOWED); return; }
            SecurityContextHolder.clearContext();
            chain.doFilter(request, response);
            return;
        }
        if (McpSettings.AUTHORIZE_PATH.equals(path)) {
            if (!"GET".equals(method)) { response.sendError(HttpServletResponse.SC_METHOD_NOT_ALLOWED); return; }
            SecurityContextHolder.clearContext();
            chain.doFilter(request, response);
            return;
        }
        if (McpSettings.PUBLIC_PATHS.contains(path)) {
            if (!"POST".equals(method)) { response.sendError(HttpServletResponse.SC_METHOD_NOT_ALLOWED); return; }
            SecurityContextHolder.clearContext();
            chain.doFilter(request, response);
            return;
        }
        if (!McpSettings.MCP_PATH.equals(path)) {
            response.sendError(HttpServletResponse.SC_NOT_FOUND);
            return;
        }
        // Streamable HTTP without a server-initiated stream: POST only (GET/DELETE answer 405 per the transport).
        if (!"POST".equals(method)) {
            response.setHeader("Allow", "POST");
            response.sendError(HttpServletResponse.SC_METHOD_NOT_ALLOWED);
            return;
        }
        var authentication = mcpToken && authorization.startsWith("Bearer " + McpSettings.ACCESS_PREFIX)
                ? oauth.authenticate(authorization.substring("Bearer ".length()).trim())
                : java.util.Optional.<org.springframework.security.core.Authentication>empty();
        if (authentication.isEmpty()) {
            // Tells the client where to start the sign-in (RFC 9728 5.1).
            response.setHeader("WWW-Authenticate", "Bearer resource_metadata=\"" + settings.publicUrl()
                    + McpSettings.RESOURCE_METADATA + "\"" + (mcpToken ? ", error=\"invalid_token\"" : ""));
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Sign in to the Capisco MCP (administrators only)");
            return;
        }
        SecurityContextHolder.getContext().setAuthentication(authentication.get());
        try {
            chain.doFilter(request, response);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}

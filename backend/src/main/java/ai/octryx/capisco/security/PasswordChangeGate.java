package ai.octryx.capisco.security;

import ai.octryx.capisco.ui.BasePath;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Closes the API (403, {@value #CODE}) to a session marked {@link #REQUIRED} except what the password-change screen needs.
 * Not a bean, so it never runs in the servlet chain before the JWT filter.
 */
public class PasswordChangeGate extends OncePerRequestFilter {

    /** Request attribute set by {@link JwtAuthenticationFilter}. */
    public static final String REQUIRED = PasswordChangeGate.class.getName() + ".required";

    public static final String CODE = "PASSWORD_CHANGE_REQUIRED";

    /** Exact method and path (below the base path) that stay open. */
    private record Open(String method, String path, boolean prefix) {
        boolean matches(String m, String p) {
            if (method != null && !method.equals(m)) {
                return false;
            }
            return prefix ? p.startsWith(path) : p.equals(path);
        }
    }

    private static final List<Open> OPEN = List.of(
            new Open("POST", "/api/auth/change-password", false),
            new Open("GET", "/api/auth/me", false),
            new Open("POST", "/api/auth/logout", false),
            new Open("POST", "/api/auth/login", false),
            new Open("POST", "/api/auth/trusted-session", false),
            new Open("GET", "/api/auth/public/", true),
            new Open("GET", "/api/translations/", true),
            new Open("GET", "/actuator/health", true));

    /** True when a flagged session may still call this request. */
    static boolean isOpen(String method, String pathWithinApplication) {
        // The user interface itself (index.html, bundles) is not an API.
        if (!BasePath.isBackendPath(pathWithinApplication)) {
            return true;
        }
        if ("OPTIONS".equals(method)) {
            return true;
        }
        for (Open open : OPEN) {
            if (open.matches(method, pathWithinApplication)) {
                return true;
            }
        }
        return false;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (!Boolean.TRUE.equals(request.getAttribute(REQUIRED))) {
            chain.doFilter(request, response);
            return;
        }
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (isOpen(request.getMethod(), path)) {
            chain.doFilter(request, response);
            return;
        }
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write("{\"code\":\"" + CODE + "\",\"message\":"
                + "\"The password has to be changed before anything else can be used.\"}");
    }
}

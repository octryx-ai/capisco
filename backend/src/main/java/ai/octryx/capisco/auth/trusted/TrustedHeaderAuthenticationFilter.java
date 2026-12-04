package ai.octryx.capisco.auth.trusted;

import ai.octryx.capisco.user.User;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Optional;

/**
 * Authenticates every request carrying the proxy's user header, before the JWT filter and over any token; no role means 403.
 * Not a bean (see WebSecurityConfig).
 */
public class TrustedHeaderAuthenticationFilter extends OncePerRequestFilter {

    /** Request attribute: this request was authenticated from the proxy's headers. */
    public static final String AUTHENTICATED_BY_HEADER = TrustedHeaderAuthenticationFilter.class.getName();

    private final TrustedHeaderSettings settings;
    private final TrustedHeaderUserService users;

    public TrustedHeaderAuthenticationFilter(TrustedHeaderSettings settings, TrustedHeaderUserService users) {
        this.settings = settings;
        this.users = users;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !settings.enabled();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String username = request.getHeader(settings.userHeader());
        if (!StringUtils.hasText(username)) {
            chain.doFilter(request, response);
            return;
        }
        Optional<User> user = users.resolve(username, request.getHeader(settings.groupsHeader()));
        if (user.isEmpty()) {
            response.sendError(HttpServletResponse.SC_FORBIDDEN,
                    "No application role for this user's groups");
            return;
        }
        List<GrantedAuthority> authorities = user.get().getRoles().stream()
                .map(role -> (GrantedAuthority) new SimpleGrantedAuthority(
                        role.startsWith("ROLE_") ? role : "ROLE_" + role))
                .toList();
        var principal = new org.springframework.security.core.userdetails.User(
                user.get().getUsername(), "", authorities);
        var authentication = new UsernamePasswordAuthenticationToken(principal, null, authorities);
        authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
        SecurityContextHolder.getContext().setAuthentication(authentication);
        request.setAttribute(AUTHENTICATED_BY_HEADER, Boolean.TRUE);
        chain.doFilter(request, response);
    }
}
